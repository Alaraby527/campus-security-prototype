import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Building2,
  Cctv,
  Check,
  ChevronRight,
  Crosshair,
  Layers,
  MapPin,
  Maximize2,
  Minimize2,
  Phone,
  Route,
  ShieldAlert,
  Siren,
  UserRound,
  X,
} from 'lucide-react';

import {
  LevelBadge,
  StatusBadge,
  TypeTag,
} from '@/components/security/badges';
import { EmptyState, PageHeader, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { canAccess } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { ACTIVE_EVENT_STATUSES } from '@/pages/home/helpers';
import { useAppStore } from '@/store/app-store';
import { TYPE_PLAIN } from '@/store/labels';
import type {
  Campus,
  PatrolMember,
  PatrolTrack,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';

type BuildingKind = 'building' | 'track' | 'gate' | 'small';

interface BuildingLayout {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BuildingKind;
}

interface MapPoint {
  x: number;
  y: number;
}

type LayerKey = 'alerts' | 'devices' | 'guards' | 'patrol';

type Selection =
  | { kind: 'event'; eventId: string }
  | { kind: 'building'; buildingId: string }
  | { kind: 'guard'; memberId: string }
  | { kind: 'track'; trackId: string }
  | null;

const VIEW_W = 160;
const VIEW_H = 100;
const pctX = (x: number) => `${(x / VIEW_W) * 100}%`;
const pctY = (y: number) => `${(y / VIEW_H) * 100}%`;

const CAMPUS_LAYOUTS: Record<string, BuildingLayout[]> = {
  c_east: [
    { id: 'b_dorm_a', x: 10, y: 12, w: 36, h: 22, kind: 'building' },
    { id: 'b_teach_b', x: 60, y: 10, w: 40, h: 24, kind: 'building' },
    { id: 'b_lab', x: 112, y: 10, w: 36, h: 26, kind: 'building' },
    { id: 'b_playground', x: 10, y: 52, w: 42, h: 32, kind: 'track' },
    { id: 'b_canteen', x: 112, y: 48, w: 36, h: 18, kind: 'building' },
    { id: 'b_power', x: 64, y: 66, w: 22, h: 14, kind: 'small' },
    { id: 'b_gate', x: 66, y: 88, w: 26, h: 8, kind: 'gate' },
    { id: 'b_periph', x: 130, y: 82, w: 22, h: 12, kind: 'small' },
  ],
  c_west: [
    { id: 'b_teach_c', x: 12, y: 12, w: 46, h: 24, kind: 'building' },
    { id: 'b_gym', x: 112, y: 10, w: 38, h: 28, kind: 'building' },
    { id: 'b_dorm_d', x: 14, y: 50, w: 36, h: 28, kind: 'building' },
    { id: 'b_canteen_w', x: 64, y: 48, w: 30, h: 20, kind: 'building' },
    { id: 'b_gate_w', x: 66, y: 88, w: 26, h: 8, kind: 'gate' },
    { id: 'b_periph_w', x: 130, y: 80, w: 22, h: 14, kind: 'small' },
  ],
};

const GUARD_POINTS: Record<string, MapPoint> = {
  p_li: { x: 28, y: 37 },
  p_wang: { x: 80, y: 37 },
  p_sun: { x: 98, y: 86 },
  p_zhao: { x: 35, y: 40 },
  p_zheng: { x: 32, y: 81 },
};

const LAYER_META: { key: LayerKey; label: string; color: string; icon: React.FC<{ className?: string }> }[] = [
  { key: 'alerts', label: '告警点位', color: 'bg-status-l3', icon: Siren },
  { key: 'devices', label: '监控设备', color: 'bg-emerald-500', icon: Cctv },
  { key: 'guards', label: '在岗保安', color: 'bg-blue-600', icon: UserRound },
  { key: 'patrol', label: '巡逻点位', color: 'bg-amber-500', icon: Route },
];

const centerOf = (layout: BuildingLayout): MapPoint => ({
  x: layout.x + layout.w / 2,
  y: layout.y + layout.h / 2,
});

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const deviceStatusLabel: Record<SecurityDevice['status'], string> = {
  online: '在线',
  offline: '离线',
  occluded: '被遮挡',
};

const trackPointStyle: Record<string, { dot: string; label: string }> = {
  done: { dot: 'bg-status-closed', label: '已打卡' },
  pending: { dot: 'bg-info', label: '待打卡' },
  missed: { dot: 'bg-destructive', label: '超时未打卡' },
};

const findBuildingLayoutForPoint = (
  label: string,
  layouts: BuildingLayout[],
  buildings: Campus['buildings'],
): BuildingLayout => {
  if (/门卫|门岗|校门/.test(label)) {
    const gate = layouts.find((layout) => layout.kind === 'gate');
    if (gate) return gate;
  }
  const matched = layouts.find((layout) => {
    const building = buildings.find((item) => item.id === layout.id);
    if (!building) return false;
    const short = building.name.replace(/[A-Z]\s*栋/, '').replace(/\s/g, '');
    const key = short.slice(0, 2);
    return label.includes(key);
  });
  return matched ?? layouts[0];
};

const buildingFill: Record<BuildingKind, { fill: string; stroke: string }> = {
  building: { fill: '#e6effb', stroke: '#9db6da' },
  track: { fill: '#e3f2e8', stroke: '#84b99a' },
  gate: { fill: '#fdecec', stroke: '#df9f9f' },
  small: { fill: '#eef2f7', stroke: '#c3cedd' },
};

interface CampusMapProps {
  campusId: string;
  campusName: string;
  buildings: Campus['buildings'];
  events: SecurityEvent[];
  devices: SecurityDevice[];
  guards: PatrolMember[];
  tracks: PatrolTrack[];
  layers: Record<LayerKey, boolean>;
  selected: Selection;
  onSelect: (selection: Selection) => void;
  fill?: boolean;
}

const CampusMap: React.FC<CampusMapProps> = ({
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
}) => {
  const layouts = CAMPUS_LAYOUTS[campusId] ?? CAMPUS_LAYOUTS.c_east;
  const layoutById = useMemo(
    () => Object.fromEntries(layouts.map((layout) => [layout.id, layout])) as Record<string, BuildingLayout>,
    [layouts],
  );
  const buildingName = (id: string) =>
    buildings.find((item) => item.id === id)?.name ?? id;

  const alertMarkers = useMemo(
    () =>
      events.map((event) => {
        const layout = layoutById[event.buildingId] ?? layouts[0];
        const peers = events.filter((item) => item.buildingId === event.buildingId);
        const index = peers.findIndex((item) => item.id === event.id);
        const total = Math.max(peers.length, 1);
        return {
          event,
          x: clamp(layout.x + layout.w - 3 - (index % 2) * 5, 3, VIEW_W - 3),
          y: clamp(layout.y + 3 + Math.floor(index / 2) * 5, 3, VIEW_H - 3),
        };
      }),
    [events, layoutById, layouts],
  );

  const deviceMarkers = useMemo(() => {
    const byBuilding: Record<string, number> = {};
    return devices.flatMap((device) => {
      const layout = layoutById[device.buildingId];
      if (!layout) return [];
      const index = byBuilding[device.buildingId] ?? 0;
      byBuilding[device.buildingId] = index + 1;
      return [
        {
          device,
          x: layout.x + 3 + (index % 5) * 3.1,
          y: layout.y + layout.h - 2.6 - Math.floor(index / 5) * 2.5,
        },
      ];
    });
  }, [devices, layoutById]);

  const patrolMarkers = useMemo(() => {
    const raw = tracks.flatMap((track, trackIndex) =>
      track.points.map((point, pointIndex) => {
        const layout = findBuildingLayoutForPoint(point.label, layouts, buildings);
        return {
          track,
          point,
          pointIndex,
          trackIndex,
          layoutId: layout.id,
          x: centerOf(layout).x,
          y: centerOf(layout).y,
        };
      }),
    );
    const groups: Record<string, number> = {};
    return raw.map((marker) => {
      const index = groups[marker.layoutId] ?? 0;
      groups[marker.layoutId] = index + 1;
      const layout = layoutById[marker.layoutId] ?? layouts[0];
      const radiusX = Math.min(layout.w / 2 - 2, 9);
      const radiusY = Math.min(layout.h / 2 - 2, 10);
      const angle = -Math.PI / 2 + (Math.PI * 2 * index) / 4 + (marker.trackIndex % 2) * 0.35;
      return {
        ...marker,
        x: clamp(marker.x + Math.cos(angle) * radiusX, 4, VIEW_W - 4),
        y: clamp(marker.y + Math.sin(angle) * radiusY, 4, VIEW_H - 4),
      };
    });
  }, [buildings, layoutById, layouts, tracks]);

  const guardMarkers = useMemo(
    () =>
      guards.map((member) => {
        const explicit = GUARD_POINTS[member.id];
        if (explicit) return { member, ...explicit };
        const layout = layouts.find((item) =>
          member.zone.includes(buildingName(item.id).slice(0, 2)),
        );
        const center = layout ? centerOf(layout) : { x: 80, y: 50 };
        return { member, x: center.x, y: clamp(center.y + 8, 5, VIEW_H - 5) };
      }),
    [buildings, guards, layouts],
  );

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden rounded-xl border border-border bg-[#eef5ee] select-none',
        fill ? 'h-full' : 'aspect-[16/10]',
      )}
      onClick={() => onSelect(null)}
    >
      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`map-bg-${campusId}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f1f7f1" />
            <stop offset="100%" stopColor="#e7f1ea" />
          </linearGradient>
        </defs>
        <rect width={VIEW_W} height={VIEW_H} fill={`url(#map-bg-${campusId})`} />

        {/* 绿地与树木装饰 */}
        <ellipse cx="148" cy="44" rx="18" ry="14" fill="#dcecdf" opacity="0.8" />
        <ellipse cx="8" cy="86" rx="14" ry="12" fill="#dcecdf" opacity="0.8" />
        {[
          [150, 8],
          [155, 16],
          [146, 18],
          [6, 48],
          [154, 70],
          [8, 96],
        ].map(([x, y], index) => (
          <circle key={index} cx={x} cy={y} r="2" fill="#b7d6bf" opacity="0.85" />
        ))}

        {/* 道路 */}
        <rect x="77.5" y="36" width="5" height="58" rx="1.5" fill="#ffffff" opacity="0.95" />
        <rect x="2" y="39" width="156" height="4.5" rx="1.5" fill="#ffffff" opacity="0.95" />
        <line x1="79.5" y1="40" x2="79.5" y2="88" stroke="#d7e0ea" strokeWidth="0.35" strokeDasharray="2 2" />
        <line x1="10" y1="41.2" x2="150" y2="41.2" stroke="#d7e0ea" strokeWidth="0.35" strokeDasharray="2 2" />

        {/* 楼栋 */}
        {layouts.map((layout) => {
          const name = buildingName(layout.id);
          const active = selected?.kind === 'building' && selected.buildingId === layout.id;
          const palette = buildingFill[layout.kind];
          const center = centerOf(layout);
          return (
            <g
              key={layout.id}
              className="cursor-pointer"
              onClick={(event) => {
                event.stopPropagation();
                onSelect({ kind: 'building', buildingId: layout.id });
              }}
            >
              {layout.kind === 'track' ? (
                <>
                  <rect
                    x={layout.x}
                    y={layout.y}
                    width={layout.w}
                    height={layout.h}
                    rx={layout.h / 2}
                    fill={palette.fill}
                    stroke={active ? '#2563eb' : palette.stroke}
                    strokeWidth={active ? 1.1 : 0.5}
                  />
                  <rect
                    x={layout.x + 5}
                    y={layout.y + 5}
                    width={layout.w - 10}
                    height={layout.h - 10}
                    rx={(layout.h - 10) / 2}
                    fill="#cde6d6"
                    stroke={palette.stroke}
                    strokeWidth="0.35"
                  />
                  <ellipse
                    cx={center.x}
                    cy={center.y}
                    rx={layout.w / 2 - 8}
                    ry={layout.h / 2 - 8}
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="0.5"
                    strokeDasharray="1.6 1.8"
                  />
                </>
              ) : (
                <>
                  <rect
                    x={layout.x}
                    y={layout.y}
                    width={layout.w}
                    height={layout.h}
                    rx="2.2"
                    fill={palette.fill}
                    stroke={active ? '#2563eb' : palette.stroke}
                    strokeWidth={active ? 1.1 : 0.5}
                  />
                  {layout.kind === 'building' ? (
                    <rect
                      x={layout.x + 2.2}
                      y={layout.y + 2.2}
                      width={layout.w - 4.4}
                      height={2.6}
                      rx="0.8"
                      fill="#ffffff"
                      opacity="0.55"
                    />
                  ) : null}
                </>
              )}
              <text
                x={center.x}
                y={center.y + 1}
                textAnchor="middle"
                fontSize={name.length > 5 ? 2.7 : 3.2}
                fontWeight={600}
                fill="#334155"
              >
                {name}
              </text>
            </g>
          );
        })}
      </svg>

      {/* 校名标签 */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-1.5 rounded-md border border-white/70 bg-white/85 px-2 py-1 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur">
        <MapPin className="size-3.5 text-primary" />
        {campusName}
      </div>

      {/* 设备图层 */}
      {layers.devices
        ? deviceMarkers.map(({ device, x, y }) => (
            <button
              key={device.id}
              type="button"
              title={`${device.name} · ${device.areaName} · ${deviceStatusLabel[device.status]}`}
              aria-label={`${device.name} ${deviceStatusLabel[device.status]}`}
              className={cn(
                'absolute z-10 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-sm transition-transform hover:scale-150',
                device.status === 'online'
                  ? 'bg-emerald-500'
                  : device.status === 'offline'
                    ? 'bg-slate-400'
                    : 'bg-amber-500',
              )}
              style={{ left: pctX(x), top: pctY(y) }}
              onClick={(event) => {
                event.stopPropagation();
                onSelect({ kind: 'building', buildingId: device.buildingId });
              }}
            />
          ))
        : null}

      {/* 巡逻点位图层 */}
      {layers.patrol
        ? patrolMarkers.map(({ track, point, pointIndex, x, y, trackIndex }) => (
            <button
              key={`${track.id}-${point.id}`}
              type="button"
              title={`${track.patrolName} · ${point.label} · ${point.time}（${trackPointStyle[point.status].label}）`}
              aria-label={`巡逻点 ${point.label} ${point.time}`}
              className={cn(
                'absolute z-20 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white shadow-md transition-transform hover:scale-110',
                trackPointStyle[point.status].dot,
                selected?.kind === 'track' && selected.trackId === track.id
                  ? 'ring-2 ring-primary/40'
                  : '',
              )}
              style={{
                left: pctX(x),
                top: pctY(y),
                opacity: track.status === 'done' ? 0.72 : 1,
              }}
              onClick={(event) => {
                event.stopPropagation();
                onSelect({ kind: 'track', trackId: track.id });
              }}
            >
              {trackIndex + 1}-{pointIndex + 1}
            </button>
          ))
        : null}

      {/* 保安图层 */}
      {layers.guards
        ? guardMarkers.map(({ member, x, y }) => (
            <button
              key={member.id}
              type="button"
              title={`${member.name} · ${member.zone}${member.online ? '' : '（离线）'}`}
              aria-label={`保安 ${member.name}${member.online ? '' : ' 离线'}`}
              className={cn(
                'absolute z-20 flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white px-1 text-[10px] font-bold text-white shadow-md transition-transform hover:scale-110',
                member.online ? 'bg-blue-600' : 'bg-slate-400',
                selected?.kind === 'guard' && selected.memberId === member.id
                  ? 'scale-110 ring-2 ring-primary/40'
                  : '',
              )}
              style={{ left: pctX(x), top: pctY(y) }}
              onClick={(event) => {
                event.stopPropagation();
                onSelect({ kind: 'guard', memberId: member.id });
              }}
            >
              {member.name.slice(0, 1)}
            </button>
          ))
        : null}

      {/* 告警图层 */}
      {layers.alerts
        ? alertMarkers.map(({ event, x, y }) => {
            const selectedEvent =
              selected?.kind === 'event' && selected.eventId === event.id;
            return (
              <button
                key={event.id}
                type="button"
                title={`${event.buildingName} · ${event.areaName} · ${event.level}`}
                aria-label={`告警 ${event.level} ${event.buildingName} ${event.areaName}`}
                className="absolute z-30 -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110"
                style={{ left: pctX(x), top: pctY(y) }}
                onClick={(pointerEvent) => {
                  pointerEvent.stopPropagation();
                  onSelect({ kind: 'event', eventId: event.id });
                }}
              >
                <span
                  className={cn(
                    'relative flex size-6 items-center justify-center rounded-full border-2 border-white text-white shadow-md',
                    event.level === 'L3'
                      ? 'bg-status-l3'
                      : event.level === 'L2'
                        ? 'bg-status-l2'
                        : 'bg-status-l1',
                    selectedEvent ? 'scale-110 ring-4 ring-primary/25' : '',
                  )}
                >
                  {event.level === 'L3' ? (
                    <span className="absolute inset-0 animate-ping rounded-full bg-status-l3/40" />
                  ) : null}
                  <Siren className="relative size-3" />
                </span>
              </button>
            );
          })
        : null}
    </div>
  );
};

const MapPage: React.FC = () => {
  const {
    state,
    campuses,
    currentUser,
    patrolMembers,
    eventById,
  } = useAppStore();
  const role = currentUser?.role ?? 'safety';
  const canSwitchCampus =
    role === 'ops' && state.perms.opsCrossCampus;
  const defaultCampusId =
    role === 'safety' || role === 'patrol'
      ? (currentUser?.campusId && currentUser.campusId !== 'all'
          ? currentUser.campusId
          : state.activeCampusId === 'all'
            ? 'c_east'
            : state.activeCampusId)
      : state.activeCampusId === 'all'
        ? 'c_east'
        : state.activeCampusId;

  const [campusTab, setCampusTab] = useState<string>(defaultCampusId);
  const campusId = canSwitchCampus ? campusTab : defaultCampusId;
  const [selected, setSelected] = useState<Selection>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    alerts: true,
    devices: true,
    guards: true,
    patrol: true,
  });

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const campus = campuses.find((item) => item.id === campusId) ?? campuses[0];

  const campusEvents = useMemo(
    () => state.events.filter((event) => event.campusId === campusId),
    [state.events, campusId],
  );
  const activeEvents = useMemo(
    () =>
      campusEvents.filter((event) =>
        ACTIVE_EVENT_STATUSES.includes(event.status),
      ),
    [campusEvents],
  );
  const campusDevices = useMemo(
    () => state.devices.filter((device) => device.campusId === campusId),
    [state.devices, campusId],
  );
  const campusGuards = useMemo(
    () =>
      patrolMembers.filter((member) => member.campusId === campusId),
    [patrolMembers, campusId],
  );
  const campusTracks = useMemo(
    () =>
      (state.patrolTracks ?? []).filter((track) => track.campusId === campusId),
    [state.patrolTracks, campusId],
  );

  const onlineGuards = campusGuards.filter((member) => member.online).length;
  const onlineDevices = campusDevices.filter(
    (device) => device.status === 'online',
  ).length;
  const patrolPointCount = campusTracks.reduce(
    (total, track) => total + track.points.length,
    0,
  );

  const layerCounts: Record<LayerKey, number> = {
    alerts: activeEvents.length,
    devices: campusDevices.length,
    guards: onlineGuards,
    patrol: patrolPointCount,
  };

  const selectedEvent =
    selected?.kind === 'event'
      ? eventById(selected.eventId) ?? campusEvents.find((item) => item.id === selected.eventId)
      : undefined;
  const selectedBuilding =
    selected?.kind === 'building'
      ? campus.buildings.find((item) => item.id === selected.buildingId)
      : undefined;
  const selectedGuard =
    selected?.kind === 'guard'
      ? patrolMembers.find((item) => item.id === selected.memberId)
      : undefined;
  const selectedTrack =
    selected?.kind === 'track'
      ? campusTracks.find((item) => item.id === selected.trackId)
      : undefined;

  const canViewMonitor = canAccess(role, '/monitor');
  const canViewAlerts = canAccess(role, '/alerts');
  const canViewAttendance = canAccess(role, '/attendance');
  const canViewDevices = canAccess(role, '/devices');

  const toggleLayer = (key: LayerKey) =>
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  const mapElement = (fill = false) => (
    <CampusMap
      campusId={campusId}
      campusName={campus?.name ?? campusId}
      buildings={campus?.buildings ?? []}
      events={activeEvents}
      devices={campusDevices}
      guards={campusGuards}
      tracks={campusTracks}
      layers={layers}
      selected={selected}
      onSelect={setSelected}
      fill={fill}
    />
  );

  const buildingAlerts = selectedBuilding
    ? activeEvents.filter((event) => event.buildingId === selectedBuilding.id)
    : [];
  const buildingDevices = selectedBuilding
    ? campusDevices.filter((device) => device.buildingId === selectedBuilding.id)
    : [];
  const buildingGuards = selectedBuilding
    ? campusGuards.filter((member) => member.zone.includes(selectedBuilding.name))
    : [];

  const renderDetail = () => {
    if (selectedEvent) {
      return (
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={selectedEvent.level} />
              <TypeTag type={selectedEvent.type} />
              <StatusBadge status={selectedEvent.status} />
            </div>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:bg-accent"
              aria-label="关闭详情"
              onClick={() => setSelected(null)}
            >
              <X className="size-3.5" />
            </button>
          </div>
          <div>
            <p className="text-[15px] font-semibold">
              {selectedEvent.buildingName} · {selectedEvent.areaName}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {TYPE_PLAIN[selectedEvent.type]}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
              <dt className="text-[11px] text-muted-foreground">告警编号</dt>
              <dd className="mt-0.5 font-medium tnum">{selectedEvent.id}</dd>
            </div>
            <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
              <dt className="text-[11px] text-muted-foreground">楼层 / 时间</dt>
              <dd className="mt-0.5 font-medium">
                {selectedEvent.floor} ·{' '}
                {new Date(selectedEvent.createdAt).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" className="flex-1">
              <Link
                to={
                  canViewAlerts
                    ? `/alerts?focus=${selectedEvent.id}`
                    : `/alerts/${selectedEvent.id}`
                }
              >
                {role === 'safety'
                  ? '去处置'
                  : canViewAlerts
                    ? '打开告警中心'
                    : '查看事件'}
                <ChevronRight className="size-4" />
              </Link>
            </Button>
            {selectedBuilding ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setSelected({
                    kind: 'building',
                    buildingId: selectedEvent.buildingId,
                  })
                }
              >
                看楼栋
              </Button>
            ) : null}
          </div>
        </div>
      );
    }

    if (selectedBuilding) {
      const online = buildingDevices.filter(
        (device) => device.status === 'online',
      ).length;
      return (
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                <Building2 className="size-4 text-primary" />
                {selectedBuilding.name}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                共 {selectedBuilding.floors} 层 · 点位与设备情况
              </p>
            </div>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:bg-accent"
              aria-label="关闭详情"
              onClick={() => setSelected(null)}
            >
              <X className="size-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md border border-border bg-muted/30 px-2 py-2">
              <p className="text-lg font-semibold tnum text-status-l3">
                {buildingAlerts.length}
              </p>
              <p className="text-[10px] text-muted-foreground">进行中告警</p>
            </div>
            <div className="rounded-md border border-border bg-muted/30 px-2 py-2">
              <p className="text-lg font-semibold tnum text-emerald-600">
                {online}/{buildingDevices.length}
              </p>
              <p className="text-[10px] text-muted-foreground">设备在线</p>
            </div>
            <div className="rounded-md border border-border bg-muted/30 px-2 py-2">
              <p className="text-lg font-semibold tnum text-blue-600">
                {buildingGuards.length}
              </p>
              <p className="text-[10px] text-muted-foreground">责任保安</p>
            </div>
          </div>

          {buildingAlerts.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                进行中的告警
              </p>
              <ul className="space-y-1.5">
                {buildingAlerts.map((event) => (
                  <li key={event.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-left text-xs hover:border-primary/40 hover:bg-primary/[0.04]"
                      onClick={() =>
                        setSelected({ kind: 'event', eventId: event.id })
                      }
                    >
                      <LevelBadge level={event.level} compact />
                      <span className="min-w-0 flex-1 truncate">
                        {event.areaName}
                      </span>
                      <StatusBadge status={event.status} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
              该楼栋当前没有进行中的告警。
            </p>
          )}

          {buildingDevices.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                设备（{buildingDevices.length}）
              </p>
              <ul className="space-y-1">
                {buildingDevices.slice(0, 5).map((device) => (
                  <li
                    key={device.id}
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                  >
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        device.status === 'online'
                          ? 'bg-emerald-500'
                          : device.status === 'offline'
                            ? 'bg-slate-400'
                            : 'bg-amber-500',
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate text-foreground">
                      {device.name}
                    </span>
                    <span className="shrink-0 text-[11px]">
                      {deviceStatusLabel[device.status]}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {canViewAlerts ? (
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link to={`/alerts?status=active`}>
                  查看全部告警
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            ) : null}
            {canViewMonitor ? (
              <Button asChild size="sm" variant="outline">
                <Link to="/monitor">实时监控</Link>
              </Button>
            ) : null}
          </div>
          {!canViewAlerts && !canViewMonitor ? (
            <p className="text-[11px] text-muted-foreground">
              当前角色只能在地图上查看点位，不能进入告警中心。
            </p>
          ) : null}
        </div>
      );
    }

    if (selectedGuard) {
      const openTasks = state.tasks.filter(
        (task) =>
          task.patrolId === selectedGuard.id && task.status !== 'done',
      ).length;
      return (
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-full text-sm font-semibold text-white',
                  selectedGuard.online ? 'bg-blue-600' : 'bg-slate-400',
                )}
              >
                {selectedGuard.name.slice(0, 1)}
              </span>
              <div>
                <p className="text-[15px] font-semibold">{selectedGuard.name}</p>
                <p className="text-[11px] text-muted-foreground">
                  保安 · {selectedGuard.online ? '在岗' : '离线'}
                </p>
              </div>
            </div>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:bg-accent"
              aria-label="关闭详情"
              onClick={() => setSelected(null)}
            >
              <X className="size-3.5" />
            </button>
          </div>
          <dl className="space-y-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs">
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted-foreground">负责区域</dt>
              <dd className="text-right font-medium">{selectedGuard.zone}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">联系电话</dt>
              <dd className="flex items-center gap-1.5 font-medium tnum">
                <Phone className="size-3 text-muted-foreground" />
                {selectedGuard.phone}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-muted-foreground">未完成任务</dt>
              <dd className="font-medium tnum">{openTasks} 条</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            {canViewAttendance ? (
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link to="/attendance">
                  在岗与巡逻
                  <ChevronRight className="size-4" />
                </Link>
              </Button>
            ) : null}
            {role === 'patrol' ? (
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link to="/mobile?tab=active">我的任务</Link>
              </Button>
            ) : null}
          </div>
        </div>
      );
    }

    if (selectedTrack) {
      const doneCount = selectedTrack.points.filter(
        (point) => point.status === 'done',
      ).length;
      return (
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                <Route className="size-4 text-primary" />
                {selectedTrack.patrolName} 的巡逻线
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {selectedTrack.zone} · 已打卡 {doneCount}/{selectedTrack.points.length}
              </p>
            </div>
            <button
              type="button"
              className="rounded p-1 text-muted-foreground hover:bg-accent"
              aria-label="关闭详情"
              onClick={() => setSelected(null)}
            >
              <X className="size-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            最近位置：{selectedTrack.lastSeen}
          </p>
          <ul className="space-y-2">
            {selectedTrack.points.map((point, index) => (
              <li key={point.id} className="flex items-center gap-2 text-xs">
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white',
                    trackPointStyle[point.status].dot,
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{point.label}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {point.time}
                </span>
                <span
                  className={cn(
                    'w-16 shrink-0 text-right text-[10px]',
                    point.status === 'missed'
                      ? 'text-destructive'
                      : 'text-muted-foreground',
                  )}
                >
                  {trackPointStyle[point.status].label}
                </span>
              </li>
            ))}
          </ul>
          {canViewAttendance ? (
            <Button asChild size="sm" variant="outline" className="w-full">
              <Link to="/attendance">
                查看排班与巡逻轨迹
                <ChevronRight className="size-4" />
              </Link>
            </Button>
          ) : null}
        </div>
      );
    }

    return (
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <p className="text-lg font-semibold tnum text-status-l3">
              {activeEvents.length}
            </p>
            <p className="text-[10px] text-muted-foreground">进行中告警</p>
          </div>
          <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <p className="text-lg font-semibold tnum text-blue-600">
              {onlineGuards}/{campusGuards.length}
            </p>
            <p className="text-[10px] text-muted-foreground">保安在岗</p>
          </div>
          <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <p className="text-lg font-semibold tnum text-emerald-600">
              {onlineDevices}/{campusDevices.length}
            </p>
            <p className="text-[10px] text-muted-foreground">设备在线</p>
          </div>
          <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
            <p className="text-lg font-semibold tnum text-amber-600">
              {patrolPointCount}
            </p>
            <p className="text-[10px] text-muted-foreground">今日巡逻点位</p>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
            进行中的告警（点一条看位置）
          </p>
          {activeEvents.length > 0 ? (
            <ul className="space-y-1.5">
              {activeEvents.slice(0, 5).map((event) => (
                <li key={event.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-left text-xs hover:border-primary/40 hover:bg-primary/[0.04]"
                    onClick={() =>
                      setSelected({ kind: 'event', eventId: event.id })
                    }
                  >
                    <LevelBadge level={event.level} compact />
                    <span className="min-w-0 flex-1 truncate">
                      {event.buildingName} · {event.areaName}
                    </span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
              当前没有进行中的告警，可以到告警中心看历史记录。
            </p>
          )}
        </div>
        <p className="flex items-start gap-1.5 rounded-md bg-primary/[0.05] px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
          <Crosshair className="mt-0.5 size-3.5 shrink-0 text-primary" />
          点地图上的楼栋、告警、设备、保安或巡逻数字点，可以查看对应详情。
        </p>
      </div>
    );
  };

  const detailTitle = selectedEvent
    ? '告警点位'
    : selectedBuilding
      ? '楼栋详情'
      : selectedGuard
        ? '保安详情'
        : selectedTrack
          ? '巡逻线路'
          : '校区态势';

  if (!campus) {
    return (
      <EmptyState
        title="暂无校区数据"
        description="请先在系统管理里配置校区。"
        icon={<Building2 className="size-4" />}
      />
    );
  }

  return (
    <div className="space-y-5 rise">
      <PageHeader
        title="校园地图"
        description="把楼栋、告警点位、设备、保安和巡逻点位放到一张图上，点一下就能看到详情。"
      >
        {canSwitchCampus ? (
          <div className="flex items-center gap-1 rounded-md border border-border bg-card p-0.5 text-xs">
            {campuses.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  'rounded px-2.5 py-1.5 transition-colors',
                  campusId === item.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
                onClick={() => {
                  setCampusTab(item.id);
                  setSelected(null);
                }}
              >
                {item.shortName}
              </button>
            ))}
          </div>
        ) : (
          <span className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
            {campus.shortName} · 本校区
          </span>
        )}
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setFullscreen(true)}
        >
          <Maximize2 className="size-3.5" />
          全屏查看
        </Button>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="space-y-4">
          <Panel
            title={`${campus.name} · 态势图`}
            subtitle="示意地图：点位为演示坐标，可随真实点位数据接入"
            extra={
              selected ? (
                <button
                  type="button"
                  className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                  onClick={() => setSelected(null)}
                >
                  <X className="size-3.5" />
                  清除选择
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground">
                  点击点位看详情
                </span>
              )
            }
            bodyClassName="p-3"
          >
            {mapElement()}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-status-l3" />
                告警点位
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                设备在线
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-blue-600" />
                在岗保安
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-status-closed" />
                已打卡
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-info" />
                待打卡
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-destructive" />
                超时未打卡
              </span>
            </div>
          </Panel>

          <div className="grid gap-3 sm:grid-cols-3">
            {(() => {
              const cards = [
                {
                  to: '/alerts?status=active',
                  can: canViewAlerts,
                  icon: <ShieldAlert className="size-4" />,
                  iconClass: 'bg-status-l3/10 text-status-l3',
                  title: `${activeEvents.length} 条告警进行中`,
                  hint: canViewAlerts
                    ? '打开告警中心按状态看'
                    : '点地图上的告警图标看详情',
                },
                {
                  to: '/attendance',
                  can: canViewAttendance,
                  icon: <UserRound className="size-4" />,
                  iconClass: 'bg-blue-600/10 text-blue-600',
                  title: `${onlineGuards} 名保安在岗`,
                  hint: canViewAttendance
                    ? '看排班、在岗异常与巡逻轨迹'
                    : '点地图上的保安图标看详情',
                },
                {
                  to: '/devices',
                  can: canViewDevices,
                  icon: <Cctv className="size-4" />,
                  iconClass: 'bg-emerald-500/10 text-emerald-600',
                  title: `设备在线 ${onlineDevices}/${campusDevices.length}`,
                  hint: canViewDevices
                    ? '看设备状态与工单'
                    : '点楼栋可查看设备状态',
                },
              ];
              return cards.map((card) => {
                const inner = (
                  <>
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-lg',
                        card.iconClass,
                      )}
                    >
                      {card.icon}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-medium">
                        {card.title}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted-foreground">
                        {card.hint}
                      </span>
                    </span>
                  </>
                );
                return card.can ? (
                  <Link
                    key={card.to}
                    to={card.to}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm transition-colors hover:border-primary/40"
                  >
                    {inner}
                  </Link>
                ) : (
                  <div
                    key={card.to}
                    className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-sm"
                  >
                    {inner}
                  </div>
                );
              });
            })()}
          </div>
        </div>

        <aside className="space-y-4">
          <Panel title="地图图层" subtitle="勾选要在地图上显示的点位">
            <ul className="divide-y divide-border">
              {LAYER_META.map((meta) => {
                const on = layers[meta.key];
                return (
                  <li key={meta.key}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-accent/40"
                      onClick={() => toggleLayer(meta.key)}
                    >
                      <span
                        className={cn(
                          'flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
                          on
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background',
                        )}
                      >
                        {on ? <Check className="size-3" /> : null}
                      </span>
                      <span className={cn('size-2 rounded-full', meta.color)} />
                      <span className="flex items-center gap-1.5 text-[13px]">
                        <meta.icon className="size-3.5 text-muted-foreground" />
                        {meta.label}
                      </span>
                      <span className="ml-auto text-xs text-muted-foreground tnum">
                        {layerCounts[meta.key]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-border px-4 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
              <Layers className="mr-1 inline size-3.5 text-primary" />
              图层开关只影响地图上的圆点，不影响告警中心和数据统计。
            </div>
          </Panel>

          <Panel
            title={detailTitle}
            extra={
              selected ? (
                <span className="text-[11px] text-muted-foreground">
                  点地图空白处可返回
                </span>
              ) : null
            }
          >
            {renderDetail()}
          </Panel>
        </aside>
      </div>

      {fullscreen
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6"
              onClick={() => setFullscreen(false)}
            >
              <div
                className="flex h-[90vh] w-full max-w-[1280px] flex-col overflow-hidden rounded-xl bg-card shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {campus.name} · 校园地图
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      点击点位查看详情，按 Esc 或右上角关闭
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => setFullscreen(false)}
                  >
                    <Minimize2 className="size-3.5" />
                    退出全屏
                  </Button>
                </div>
                <div className="min-h-0 flex-1 p-3 sm:p-4">
                  {mapElement(true)}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
};

export default MapPage;