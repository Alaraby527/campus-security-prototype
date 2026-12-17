import React, { useEffect, useMemo, useRef } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import {
  CAMPUS_LAYOUTS,
  GUARD_POINTS,
  VIEW_H,
  VIEW_W,
  campusBounds,
  centerOf,
  clamp,
  computeRegionStatuses,
  findBuildingLayoutForPoint,
  geoPointToLatLng,
  layoutToBounds,
  type RegionStatusKey,
} from '@/lib/campus-geo';
import { cn } from '@/lib/utils';
import type {
  Campus,
  PatrolMember,
  PatrolTrack,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';

export type MapLayerKey = 'alerts' | 'devices' | 'guards' | 'patrol';
export type MapStyleKey = 'standard' | 'satellite';

export type MapSelection =
  | { kind: 'event'; eventId: string }
  | { kind: 'building'; buildingId: string }
  | { kind: 'guard'; memberId: string }
  | { kind: 'track'; trackId: string }
  | null;

interface RealCampusMapProps {
  campusId: string;
  campusName: string;
  buildings: Campus['buildings'];
  events: SecurityEvent[];
  devices: SecurityDevice[];
  guards: PatrolMember[];
  tracks: PatrolTrack[];
  layers: Record<MapLayerKey, boolean>;
  selected: MapSelection;
  onSelect: (selection: MapSelection) => void;
  fill?: boolean;
  dark?: boolean;
  mapStyle?: MapStyleKey;
  className?: string;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ] as string,
  );

const tileUrlFor = (style: MapStyleKey) =>
  style === 'satellite'
    ? 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}'
    : 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}';

const REGION_PALETTE: Record<
  RegionStatusKey,
  { stroke: string; fill: string; pill: string }
> = {
  alert: { stroke: '#ef4444', fill: '#ef4444', pill: '#dc2626' },
  watch: { stroke: '#f59e0b', fill: '#f59e0b', pill: '#d97706' },
  normal: { stroke: '#10b981', fill: '#10b981', pill: '#059669' },
};

const deviceColor: Record<SecurityDevice['status'], string> = {
  online: '#10b981',
  offline: '#94a3b8',
  occluded: '#f59e0b',
};

const deviceStatusLabel: Record<SecurityDevice['status'], string> = {
  online: '在线',
  offline: '离线',
  occluded: '被遮挡',
};

const RealCampusMap: React.FC<RealCampusMapProps> = ({
  campusId,
  campusName,
  buildings,
  events,
  devices,
  guards,
  tracks,
  layers,
  selected,
  onSelect,
  fill = false,
  dark = false,
  mapStyle = 'standard',
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const layouts = useMemo(
    () => CAMPUS_LAYOUTS[campusId] ?? CAMPUS_LAYOUTS.c_east,
    [campusId],
  );
  const layoutById = useMemo(
    () =>
      Object.fromEntries(layouts.map((layout) => [layout.id, layout])) as Record<
        string,
        (typeof layouts)[number]
      >,
    [layouts],
  );

  const regionStatuses = useMemo(
    () =>
      computeRegionStatuses({
        campusId,
        buildings,
        events,
        devices,
        guards,
        tracks,
      }),
    [buildings, campusId, devices, events, guards, tracks],
  );

  // 初始化地图实例
  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      attributionControl: false,
      zoomControl: false,
      minZoom: 13,
      maxZoom: 19,
      preferCanvas: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.setView(CAMPUS_GEO_FALLBACK, 17);
    map.on('click', () => onSelectRef.current(null));
    mapRef.current = map;

    const invalidate = () => map.invalidateSize();
    const observer = new ResizeObserver(invalidate);
    observer.observe(containerRef.current);
    const timers = [60, 260, 620].map((delay) =>
      window.setTimeout(invalidate, delay),
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      observer.disconnect();
      mapRef.current = null;
      tileRef.current = null;
      map.remove();
    };
  }, []);

  // 切换校区时自动缩放到校区范围
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = L.latLngBounds(campusBounds(campusId, layouts));
    const wide = map.getSize().x >= 1024;
    if (dark && wide) {
      map.fitBounds(bounds, {
        paddingTopLeft: [278, 96],
        paddingBottomRight: [328, 64],
        maxZoom: 18,
        animate: false,
      });
    } else {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 18, animate: false });
    }
    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(timer);
  }, [campusId, dark, layouts]);

  // 底图切换：高德标准图 / 卫星影像
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    const tiles = L.tileLayer(tileUrlFor(mapStyle), {
      subdomains: '1234',
      minZoom: 13,
      maxZoom: 19,
      className: 'campus-map-tile',
    });
    tiles.addTo(map);
    tiles.bringToBack();
    tileRef.current = tiles;
    return () => {
      if (mapRef.current === map && tileRef.current === tiles) {
        map.removeLayer(tiles);
        tileRef.current = null;
      }
    };
  }, [mapStyle]);

  // 点位、区域状态与事件图层
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const group = L.layerGroup().addTo(map);

    const buildingName = (id: string) =>
      buildings.find((item) => item.id === id)?.name ?? id;

    const tooltip = () => ({
      sticky: true,
      direction: 'top' as const,
      className: 'campus-map-tooltip',
      opacity: 0.96,
    });

    // 1. 区域状态面
    regionStatuses.forEach((item) => {
      const palette = REGION_PALETTE[item.status];
      const isActive =
        selected?.kind === 'building' && selected.buildingId === item.buildingId;
      const rectangle = L.rectangle(layoutToBounds(campusId, item.layout), {
        color: palette.stroke,
        weight: isActive ? 3 : 1.6,
        opacity: dark ? 0.95 : 0.9,
        fillColor: palette.fill,
        fillOpacity: dark ? (item.status === 'normal' ? 0.12 : 0.22) : item.status === 'normal' ? 0.08 : 0.16,
        dashArray: item.status === 'watch' ? '6 6' : undefined,
        className: 'campus-region-shape',
      });
      rectangle.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectRef.current({
          kind: 'building',
          buildingId: item.buildingId,
        });
      });
      rectangle.bindTooltip(
        `${escapeHtml(item.buildingName)} · ${item.statusLabel}`,
        tooltip(),
      );
      rectangle.addTo(group);
    });

    // 2. 巡逻路线
    const patrolMarkers: {
      track: PatrolTrack;
      point: PatrolTrack['points'][number];
      pointIndex: number;
      trackIndex: number;
      latlng: [number, number];
    }[] = [];
    tracks.forEach((track, trackIndex) => {
      const raw = track.points.map((point, pointIndex) => {
        const layout = findBuildingLayoutForPoint(
          point.label,
          layouts,
          buildings,
        );
        const center = centerOf(layout);
        return { track, point, pointIndex, trackIndex, layout, center };
      });
      const layoutGroups: Record<string, number> = {};
      const placed = raw.map((marker) => {
        const index = layoutGroups[marker.layout.id] ?? 0;
        layoutGroups[marker.layout.id] = index + 1;
        const radiusX = Math.min(marker.layout.w / 2 - 2, 9);
        const radiusY = Math.min(marker.layout.h / 2 - 2, 10);
        const angle =
          -Math.PI / 2 +
          (Math.PI * 2 * index) / 4 +
          (marker.trackIndex % 2) * 0.35;
        const x = clamp(
          marker.center.x + Math.cos(angle) * radiusX,
          4,
          VIEW_W - 4,
        );
        const y = clamp(
          marker.center.y + Math.sin(angle) * radiusY,
          4,
          VIEW_H - 4,
        );
        return {
          track: marker.track,
          point: marker.point,
          pointIndex: marker.pointIndex,
          trackIndex: marker.trackIndex,
          latlng: geoPointToLatLng(campusId, x, y),
        };
      });
      patrolMarkers.push(...placed);
    });

    if (layers.patrol) {
      tracks.forEach((track) => {
        const points = patrolMarkers.filter((item) => item.track.id === track.id);
        if (points.length < 2) return;
        const active =
          selected?.kind === 'track' && selected.trackId === track.id;
        L.polyline(
          points.map((item) => item.latlng),
          {
            color: active ? '#38bdf8' : track.status === 'done' ? '#10b981' : '#f59e0b',
            weight: active ? 3.5 : 2.2,
            opacity: active ? 0.95 : 0.72,
            dashArray: active ? undefined : '5 7',
          },
        ).addTo(group);
      });

      patrolMarkers.forEach(
        ({ track, point, pointIndex, trackIndex, latlng }) => {
          const active =
            selected?.kind === 'track' && selected.trackId === track.id;
          const icon = L.divIcon({
            className: 'campus-div-icon',
            html: `<span class="campus-patrol-marker status-${point.status} ${active ? 'is-active' : ''}"><span class="num">${trackIndex + 1}-${pointIndex + 1}</span></span>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          });
          const marker = L.marker(latlng, { icon, zIndexOffset: 500 });
          marker.on('click', (event) => {
            L.DomEvent.stopPropagation(event);
            onSelectRef.current({ kind: 'track', trackId: track.id });
          });
          marker.bindTooltip(
            `${escapeHtml(track.patrolName)} · ${escapeHtml(point.label)} · ${point.time}`,
            tooltip(),
          );
          marker.addTo(group);
        },
      );
    }

    // 3. 监控设备
    if (layers.devices) {
      const byBuilding: Record<string, number> = {};
      devices.forEach((device) => {
        const layout = layoutById[device.buildingId];
        if (!layout) return;
        const index = byBuilding[device.buildingId] ?? 0;
        byBuilding[device.buildingId] = index + 1;
        const x = layout.x + 4 + (index % 5) * 3.1;
        const y = layout.y + layout.h - 3 - Math.floor(index / 5) * 3;
        const marker = L.circleMarker(
          geoPointToLatLng(campusId, x, y),
          {
            radius: 4,
            color: '#ffffff',
            weight: 1.2,
            fillColor: deviceColor[device.status],
            fillOpacity: 1,
          },
        );
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event);
          onSelectRef.current({
            kind: 'building',
            buildingId: device.buildingId,
          });
        });
        marker.bindTooltip(
          `${escapeHtml(device.name)} · ${escapeHtml(device.areaName)} · ${deviceStatusLabel[device.status]}`,
          tooltip(),
        );
        marker.addTo(group);
      });
    }

    // 4. 在岗保安
    if (layers.guards) {
      guards.forEach((member) => {
        const explicit = GUARD_POINTS[member.id];
        let x = 80;
        let y = 50;
        if (explicit) {
          x = explicit.x;
          y = explicit.y;
        } else {
          const matched = layouts.find((item) =>
            member.zone.includes(buildingName(item.id).slice(0, 2)),
          );
          if (matched) {
            const center = centerOf(matched);
            x = center.x;
            y = clamp(center.y + 8, 5, VIEW_H - 5);
          }
        }
        const active =
          selected?.kind === 'guard' && selected.memberId === member.id;
        const icon = L.divIcon({
          className: 'campus-div-icon',
          html: `<span class="campus-guard-marker ${member.online ? 'is-online' : 'is-offline'} ${active ? 'is-active' : ''}">${escapeHtml(member.name.slice(0, 1))}</span>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });
        const marker = L.marker(geoPointToLatLng(campusId, x, y), {
          icon,
          zIndexOffset: 700,
        });
        marker.on('click', (event) => {
          L.DomEvent.stopPropagation(event);
          onSelectRef.current({ kind: 'guard', memberId: member.id });
        });
        marker.bindTooltip(
          `${escapeHtml(member.name)} · ${escapeHtml(member.zone)}${member.online ? '' : '（离线）'}`,
          tooltip(),
        );
        marker.addTo(group);
      });
    }

    // 5. 告警事件
    if (layers.alerts) {
      events.forEach((event) => {
        const layout = layoutById[event.buildingId] ?? layouts[0];
        const peers = events.filter(
          (item) => item.buildingId === event.buildingId,
        );
        const index = peers.findIndex((item) => item.id === event.id);
        const x = clamp(layout.x + layout.w - 5 - (index % 2) * 7, 4, VIEW_W - 4);
        const y = clamp(layout.y + 5 + Math.floor(index / 2) * 7, 4, VIEW_H - 4);
        const active =
          selected?.kind === 'event' && selected.eventId === event.id;
        const icon = L.divIcon({
          className: 'campus-div-icon',
          html: `<span class="campus-alert-marker level-${event.level.toLowerCase()} ${active ? 'is-active' : ''}"><span class="ping"></span><span class="core">${event.level}</span></span>`,
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        });
        const marker = L.marker(geoPointToLatLng(campusId, x, y), {
          icon,
          zIndexOffset: 900,
        });
        marker.on('click', (pointerEvent) => {
          L.DomEvent.stopPropagation(pointerEvent);
          onSelectRef.current({ kind: 'event', eventId: event.id });
        });
        marker.bindTooltip(
          `${escapeHtml(event.buildingName)} · ${escapeHtml(event.areaName)} · ${event.level}`,
          tooltip(),
        );
        marker.addTo(group);
      });
    }

    // 6. 区域名称与状态标签（放在较上层，便于一眼看全）
    regionStatuses.forEach((item) => {
      const palette = REGION_PALETTE[item.status];
      const center = centerOf(item.layout);
      const active =
        selected?.kind === 'building' && selected.buildingId === item.buildingId;
      const arrow =
        item.status === 'alert'
          ? '警'
          : item.status === 'watch'
            ? '注'
            : '安';
      const icon = L.divIcon({
        className: 'campus-div-icon',
        html: `<span class="campus-region-label ${dark ? 'is-dark' : ''} status-${item.status} ${active ? 'is-active' : ''}" style="--region-color:${palette.pill};border-color:${palette.stroke}"><span class="arrow">${arrow}</span><span class="name">${escapeHtml(item.buildingName)}</span></span>`,
        iconSize: [130, 26],
        iconAnchor: [65, 13],
      });
      const marker = L.marker(
        geoPointToLatLng(campusId, center.x, center.y),
        { icon, zIndexOffset: 600 },
      );
      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectRef.current({
          kind: 'building',
          buildingId: item.buildingId,
        });
      });
      marker.addTo(group);
    });

    return () => {
      group.clearLayers();
      if (mapRef.current === map) map.removeLayer(group);
    };
  }, [
    buildings,
    campusId,
    dark,
    devices,
    events,
    guards,
    layers,
    layoutById,
    layouts,
    regionStatuses,
    selected,
    tracks,
  ]);

  return (
    <div
      data-map-style={mapStyle}
      className={cn(
        'campus-real-map relative isolate w-full overflow-hidden rounded-xl border border-border bg-[#dfe9df] select-none',
        dark && 'campus-map-dark border-cyan-400/20 bg-[#07111f]',
        fill ? 'h-full' : 'aspect-[4/3] sm:aspect-[16/10]',
        className,
      )}
    >
      <div ref={containerRef} className="absolute inset-0 z-0 h-full w-full" />
      <div className="pointer-events-none absolute bottom-1 right-1 z-[500] rounded bg-black/55 px-1.5 py-0.5 text-[9px] leading-none text-white/85">
        地图底图 © 高德地图 · 演示点位
      </div>
      {!dark ? (
        <div className="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-1.5 rounded-md border border-white/70 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          {campusName}
        </div>
      ) : null}
    </div>
  );
};

export interface SchoolOverviewItem {
  campusId: string;
  campusName: string;
  schoolName: string;
  shortName: string;
  status: RegionStatusKey;
  statusLabel: string;
  activeEvents: number;
  alertRegions: number;
  watchRegions: number;
  onlineDevices: number;
  totalDevices: number;
  onlineGuards: number;
  totalGuards: number;
}

interface RealSchoolOverviewMapProps {
  items: SchoolOverviewItem[];
  onSelectCampus: (campusId: string) => void;
  fill?: boolean;
  dark?: boolean;
  mapStyle?: MapStyleKey;
  className?: string;
}

/** 区域安全负责人「全域总览」：在一张真实地图上同时展示所有学校范围与实时状态。 */
export const RealSchoolOverviewMap: React.FC<RealSchoolOverviewMapProps> = ({
  items,
  onSelectCampus,
  fill = false,
  dark = false,
  mapStyle = 'standard',
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const onSelectRef = useRef(onSelectCampus);
  onSelectRef.current = onSelectCampus;
  const itemKey = items.map((item) => item.campusId).join('|');

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current, {
      attributionControl: false,
      zoomControl: false,
      minZoom: 11,
      maxZoom: 18,
      preferCanvas: false,
    });
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.setView(CAMPUS_GEO_FALLBACK, 13);
    mapRef.current = map;

    const invalidate = () => map.invalidateSize();
    const observer = new ResizeObserver(invalidate);
    observer.observe(containerRef.current);
    const timers = [60, 260, 620].map((delay) =>
      window.setTimeout(invalidate, delay),
    );

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      observer.disconnect();
      mapRef.current = null;
      tileRef.current = null;
      map.remove();
    };
  }, []);

  // 自动缩放到所有学校范围
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !itemKey) return;
    const bounds = L.latLngBounds([]);
    items.forEach((item) => {
      const layouts = CAMPUS_LAYOUTS[item.campusId];
      if (layouts) bounds.extend(L.latLngBounds(campusBounds(item.campusId, layouts)));
    });
    if (!bounds.isValid()) return;
    const wide = map.getSize().x >= 1024;
    if (dark && wide) {
      map.fitBounds(bounds, {
        paddingTopLeft: [278, 96],
        paddingBottomRight: [328, 64],
        maxZoom: 15,
        animate: false,
      });
    } else {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 15, animate: false });
    }
    const timer = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, dark]);

  // 底图切换
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    const tiles = L.tileLayer(tileUrlFor(mapStyle), {
      subdomains: '1234',
      minZoom: 11,
      maxZoom: 19,
      className: 'campus-map-tile',
    });
    tiles.addTo(map);
    tiles.bringToBack();
    tileRef.current = tiles;
    return () => {
      if (mapRef.current === map && tileRef.current === tiles) {
        map.removeLayer(tiles);
        tileRef.current = null;
      }
    };
  }, [mapStyle]);

  // 学校范围与状态标签
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const group = L.layerGroup().addTo(map);
    const tooltip = () => ({
      sticky: true,
      direction: 'top' as const,
      className: 'campus-map-tooltip',
      opacity: 0.96,
    });

    items.forEach((item) => {
      const layouts = CAMPUS_LAYOUTS[item.campusId];
      if (!layouts || layouts.length === 0) return;
      const palette = REGION_PALETTE[item.status];
      const bounds = campusBounds(item.campusId, layouts);
      const rectangle = L.rectangle(bounds, {
        color: palette.stroke,
        weight: 2.4,
        opacity: dark ? 0.95 : 0.9,
        fillColor: palette.fill,
        fillOpacity: dark
          ? item.status === 'normal'
            ? 0.07
            : 0.16
          : item.status === 'normal'
            ? 0.06
            : 0.13,
        dashArray: item.status === 'watch' ? '7 6' : undefined,
        className: 'campus-region-shape',
      });
      rectangle.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectRef.current(item.campusId);
      });
      rectangle.bindTooltip(
        `${escapeHtml(item.schoolName)}${item.shortName && item.shortName !== item.schoolName ? ` · ${escapeHtml(item.shortName)}` : ''} · ${item.statusLabel} · ${item.activeEvents} 条告警`,
        tooltip(),
      );
      rectangle.addTo(group);

      const center = L.latLngBounds(bounds).getCenter();
      const arrow =
        item.status === 'alert' ? '警' : item.status === 'watch' ? '注' : '安';
      const icon = L.divIcon({
        className: 'campus-div-icon',
        html: `<span class="campus-school-label ${dark ? 'is-dark' : ''} status-${item.status}" style="--region-color:${palette.pill};border-color:${palette.stroke}"><span class="school-head"><span class="arrow">${arrow}</span><span class="name">${escapeHtml(item.schoolName)}</span></span><span class="school-sub">${item.shortName && item.shortName !== item.schoolName ? `${escapeHtml(item.shortName)} · ` : ''}${item.statusLabel}${item.activeEvents > 0 ? ` · 告警 ${item.activeEvents}` : ''}</span></span>`,
        iconSize: [176, 44],
        iconAnchor: [88, 22],
      });
      const marker = L.marker(center, { icon, zIndexOffset: 800 });
      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        onSelectRef.current(item.campusId);
      });
      marker.addTo(group);
    });

    return () => {
      group.clearLayers();
      if (mapRef.current === map) map.removeLayer(group);
    };
  }, [items, dark]);

  return (
    <div
      data-map-style={mapStyle}
      className={cn(
        'campus-real-map relative isolate w-full overflow-hidden rounded-xl border border-border bg-[#dfe9df] select-none',
        dark && 'campus-map-dark border-cyan-400/20 bg-[#07111f]',
        fill ? 'h-full' : 'aspect-[4/3] sm:aspect-[16/10]',
        className,
      )}
    >
      <div ref={containerRef} className="absolute inset-0 z-0 h-full w-full" />
      <div className="pointer-events-none absolute bottom-1 right-1 z-[500] rounded bg-black/55 px-1.5 py-0.5 text-[9px] leading-none text-white/85">
        地图底图 © 高德地图 · 点击学校进入
      </div>
      {!dark ? (
        <div className="pointer-events-none absolute left-3 top-3 z-[500] flex items-center gap-1.5 rounded-md border border-white/70 bg-white/90 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur">
          <span className="size-1.5 rounded-full bg-emerald-500" />
          全域总览 · {items.length} 个校区
        </div>
      ) : null}
    </div>
  );
};

const CAMPUS_GEO_FALLBACK: [number, number] = [31.2725, 120.7325];

export default RealCampusMap;
