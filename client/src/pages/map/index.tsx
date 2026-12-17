import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  Activity,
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
import RealCampusMap, {
  RealSchoolOverviewMap,
  type MapLayerKey as LayerKey,
  type MapSelection as Selection,
  type MapStyleKey,
  type SchoolOverviewItem,
} from '@/components/security/real-campus-map';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { computeRegionStatuses } from '@/lib/campus-geo';
import { canAccess } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { ACTIVE_EVENT_STATUSES } from '@/pages/home/helpers';
import { useAppStore } from '@/store/app-store';
import { TYPE_PLAIN } from '@/store/labels';
import type { SecurityDevice } from '@/store/types';

const LAYER_META: {
  key: LayerKey;
  label: string;
  color: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { key: 'alerts', label: '告警点位', color: 'bg-status-l3', icon: Siren },
  { key: 'devices', label: '监控设备', color: 'bg-emerald-500', icon: Cctv },
  { key: 'guards', label: '在岗保安', color: 'bg-blue-600', icon: UserRound },
  { key: 'patrol', label: '巡逻点位', color: 'bg-amber-500', icon: Route },
];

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

const regionStatusStyle: Record<
  string,
  { dot: string; text: string; chip: string }
> = {
  alert: {
    dot: 'bg-red-500',
    text: 'text-red-600',
    chip: 'bg-red-500/15 text-red-300 border-red-400/40',
  },
  watch: {
    dot: 'bg-amber-500',
    text: 'text-amber-600',
    chip: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  },
  normal: {
    dot: 'bg-emerald-500',
    text: 'text-emerald-600',
    chip: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  },
};

const formatClock = (timestamp: number) =>
  new Date(timestamp).toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

const MapPage: React.FC = () => {
  const { state, campuses, currentUser, patrolMembers, eventById } =
    useAppStore();
  const role = currentUser?.role ?? 'safety';
  const ownCampus = campuses.find((item) => item.id === currentUser?.campusId);
  const ownSchoolId = ownCampus?.schoolId;
  const canSwitchSchools = role === 'ops' && state.perms.opsCrossCampus;

  // 数据范围：区域安全负责人看全部学校；学校安全负责人只看本校；保安只看本校区
  const visibleCampuses = useMemo(() => {
    if (canSwitchSchools) return campuses;
    if (role === 'ops') {
      const lockedId =
        state.activeCampusId !== 'all' ? state.activeCampusId : campuses[0]?.id;
      return campuses.filter((item) => item.id === lockedId);
    }
    if (role === 'safety') {
      const scoped = ownSchoolId
        ? campuses.filter((item) => item.schoolId === ownSchoolId)
        : [];
      return scoped.length > 0
        ? scoped
        : campuses.filter((item) => item.id === currentUser?.campusId);
    }
    return campuses.filter((item) => item.id === currentUser?.campusId);
  }, [
    campuses,
    canSwitchSchools,
    currentUser?.campusId,
    ownSchoolId,
    role,
    state.activeCampusId,
  ]);

  const defaultViewId = canSwitchSchools
    ? 'all'
    : (ownCampus && visibleCampuses.some((item) => item.id === ownCampus.id)
        ? ownCampus.id
        : visibleCampuses[0]?.id) ??
      campuses[0]?.id ??
      'c_east';

  const [viewTab, setViewTab] = useState<string>(defaultViewId);
  const [selected, setSelected] = useState<Selection>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>('standard');
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    alerts: true,
    devices: true,
    guards: true,
    patrol: true,
  });
  const now = useNow(1000);

  useEffect(() => {
    setViewTab(defaultViewId);
    setSelected(null);
  }, [defaultViewId]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen]);

  const scopeAll = canSwitchSchools && viewTab === 'all';
  const campus =
    (!scopeAll &&
      (visibleCampuses.find((item) => item.id === viewTab) ??
        visibleCampuses.find((item) => item.id === defaultViewId) ??
        visibleCampuses[0] ??
        campuses[0])) ||
    null;
  const campusId = scopeAll ? '' : (campus?.id ?? '');
  const scopedCampusIds = useMemo(
    () =>
      (scopeAll ? visibleCampuses : campus ? [campus] : visibleCampuses).map(
        (item) => item.id,
      ),
    [campus, scopeAll, visibleCampuses],
  );
  const visibleSchoolCount = useMemo(
    () => new Set(visibleCampuses.map((item) => item.schoolId)).size,
    [visibleCampuses],
  );

  const campusEvents = useMemo(
    () =>
      state.events.filter((event) =>
        scopedCampusIds.includes(event.campusId),
      ),
    [scopedCampusIds, state.events],
  );
  const activeEvents = useMemo(
    () =>
      campusEvents.filter((event) =>
        ACTIVE_EVENT_STATUSES.includes(event.status),
      ),
    [campusEvents],
  );
  const campusDevices = useMemo(
    () =>
      state.devices.filter((device) =>
        scopedCampusIds.includes(device.campusId),
      ),
    [scopedCampusIds, state.devices],
  );
  const campusGuards = useMemo(
    () =>
      patrolMembers.filter((member) =>
        scopedCampusIds.includes(member.campusId),
      ),
    [patrolMembers, scopedCampusIds],
  );
  const campusTracks = useMemo(
    () =>
      (state.patrolTracks ?? []).filter((track) =>
        scopedCampusIds.includes(track.campusId),
      ),
    [scopedCampusIds, state.patrolTracks],
  );

  const regionStatuses = useMemo(
    () =>
      campus && !scopeAll
        ? computeRegionStatuses({
            campusId: campus.id,
            buildings: campus.buildings,
            events: activeEvents,
            devices: campusDevices,
            guards: campusGuards,
            tracks: campusTracks,
          })
        : [],
    [
      activeEvents,
      campus,
      campusDevices,
      campusGuards,
      campusTracks,
      scopeAll,
    ],
  );

  const overviewItems = useMemo<SchoolOverviewItem[]>(
    () =>
      visibleCampuses.map((item) => {
        const itemEvents = state.events.filter(
          (event) =>
            event.campusId === item.id &&
            ACTIVE_EVENT_STATUSES.includes(event.status),
        );
        const itemDevices = state.devices.filter(
          (device) => device.campusId === item.id,
        );
        const itemGuards = patrolMembers.filter(
          (member) => member.campusId === item.id,
        );
        const itemTracks = (state.patrolTracks ?? []).filter(
          (track) => track.campusId === item.id,
        );
        const statuses = computeRegionStatuses({
          campusId: item.id,
          buildings: item.buildings,
          events: itemEvents,
          devices: itemDevices,
          guards: itemGuards,
          tracks: itemTracks,
        });
        const alertRegions = statuses.filter(
          (region) => region.status === 'alert',
        ).length;
        const watchRegions = statuses.filter(
          (region) => region.status === 'watch',
        ).length;
        const status =
          alertRegions > 0 ? 'alert' : watchRegions > 0 ? 'watch' : 'normal';
        return {
          campusId: item.id,
          campusName: item.name,
          schoolName: item.schoolName,
          shortName: item.shortName,
          status,
          statusLabel:
            status === 'alert' ? '告警中' : status === 'watch' ? '需关注' : '正常',
          activeEvents: itemEvents.length,
          alertRegions,
          watchRegions,
          onlineDevices: itemDevices.filter(
            (device) => device.status === 'online',
          ).length,
          totalDevices: itemDevices.length,
          onlineGuards: itemGuards.filter((member) => member.online).length,
          totalGuards: itemGuards.length,
        };
      }),
    [
      patrolMembers,
      state.devices,
      state.events,
      state.patrolTracks,
      visibleCampuses,
    ],
  );

  const onlineGuards = campusGuards.filter((member) => member.online).length;
  const onlineDevices = campusDevices.filter(
    (device) => device.status === 'online',
  ).length;
  const patrolPointCount = campusTracks.reduce(
    (total, track) => total + track.points.length,
    0,
  );
  const alertRegionCount = scopeAll
    ? overviewItems.reduce((total, item) => total + item.alertRegions, 0)
    : regionStatuses.filter((item) => item.status === 'alert').length;
  const watchRegionCount = scopeAll
    ? overviewItems.reduce((total, item) => total + item.watchRegions, 0)
    : regionStatuses.filter((item) => item.status === 'watch').length;

  const layerCounts: Record<LayerKey, number> = {
    alerts: activeEvents.length,
    devices: campusDevices.length,
    guards: onlineGuards,
    patrol: patrolPointCount,
  };

  const selectedEvent =
    selected?.kind === 'event'
      ? eventById(selected.eventId) ??
        campusEvents.find((item) => item.id === selected.eventId)
      : undefined;
  const selectedBuilding =
    selected?.kind === 'building'
      ? campus?.buildings.find((item) => item.id === selected.buildingId)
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

  const switchCampus = (nextId: string) => {
    setViewTab(nextId);
    setSelected(null);
  };

  const focusEvent = (eventId: string) => {
    const event =
      eventById(eventId) ?? state.events.find((item) => item.id === eventId);
    if (scopeAll && event) setViewTab(event.campusId);
    setSelected({ kind: 'event', eventId });
  };

  const mapElement = (fill = false, dark = false) =>
    scopeAll ? (
      <RealSchoolOverviewMap
        items={overviewItems}
        onSelectCampus={(nextId) => switchCampus(nextId)}
        fill={fill}
        dark={dark}
        mapStyle={mapStyle}
      />
    ) : (
      <RealCampusMap
        campusId={campusId}
        campusName={campus?.name ?? ''}
        buildings={campus?.buildings ?? []}
        events={activeEvents}
        devices={campusDevices}
        guards={campusGuards}
        tracks={campusTracks}
        layers={layers}
        selected={selected}
        onSelect={setSelected}
        fill={fill}
        dark={dark}
        mapStyle={mapStyle}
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
                {selectedTrack.zone} · 已打卡 {doneCount}/
                {selectedTrack.points.length}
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
          点地图上的区域、楼栋、告警、设备、保安或巡逻数字点，可以查看对应详情。
        </p>
      </div>
    );
  };

  const detailTitle = selectedEvent
    ? '告警点位'
    : selectedBuilding
      ? '区域 / 楼栋详情'
      : selectedGuard
        ? '保安详情'
        : selectedTrack
          ? '巡逻线路'
          : scopeAll
            ? '全域态势'
            : '校区态势';

  if (!scopeAll && !campus) {
    return (
      <EmptyState
        title="暂无校区数据"
        description="请先在系统管理里配置校区。"
        icon={<Building2 className="size-4" />}
      />
    );
  }

  const styleToggle = (dark = false) => (
    <div
      className={cn(
        'flex items-center gap-0.5 rounded-md border p-0.5 text-[11px]',
        dark
          ? 'border-cyan-400/25 bg-cyan-400/[0.06]'
          : 'border-border bg-card',
      )}
    >
      {(
        [
          { key: 'standard', label: '标准地图' },
          { key: 'satellite', label: '卫星影像' },
        ] as { key: MapStyleKey; label: string }[]
      ).map((item) => (
        <button
          key={item.key}
          type="button"
          className={cn(
            'rounded px-2 py-1 transition-colors',
            mapStyle === item.key
              ? dark
                ? 'bg-cyan-400/20 text-cyan-100'
                : 'bg-primary text-primary-foreground'
              : dark
                ? 'text-cyan-200/65 hover:text-cyan-50'
                : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={() => setMapStyle(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );

  const campusSwitch = (dark = false) => (
    <div
      className={cn(
        'flex max-w-full items-center gap-1 overflow-x-auto rounded-md border p-0.5 text-xs',
        dark
          ? 'border-cyan-400/25 bg-cyan-400/[0.06]'
          : 'border-border bg-card',
      )}
    >
      {canSwitchSchools ? (
        <button
          type="button"
          className={cn(
            'shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 transition-colors',
            scopeAll
              ? dark
                ? 'bg-cyan-400/20 text-cyan-50'
                : 'bg-primary text-primary-foreground'
              : dark
                ? 'text-cyan-200/65 hover:text-cyan-50'
                : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={() => switchCampus('all')}
        >
          全域总览
        </button>
      ) : null}
      {visibleCampuses.map((item) => (
        <button
          key={item.id}
          type="button"
          title={item.name}
          className={cn(
            'shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 transition-colors',
            !scopeAll && campusId === item.id
              ? dark
                ? 'bg-cyan-400/20 text-cyan-50'
                : 'bg-primary text-primary-foreground'
              : dark
                ? 'text-cyan-200/65 hover:text-cyan-50'
                : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={() => switchCampus(item.id)}
        >
          {item.shortName}
        </button>
      ))}
    </div>
  );

  const scopeBadge = (
    <span className="max-w-full truncate rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-[12px] text-muted-foreground sm:text-xs">
      {role === 'ops'
        ? `可查看全部 ${visibleSchoolCount} 所学校`
        : role === 'safety'
          ? `仅看本校 · ${ownCampus?.schoolName ?? '本校'}`
          : `本校区 · ${campus?.shortName ?? '所属校区'}`}
    </span>
  );

  const liveClock = (
    <span className="inline-flex items-center gap-2">
      <span className="relative flex size-2">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-70" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
      </span>
      <span>实时刷新</span>
      <span className="font-mono text-[13px] font-semibold text-cyan-200 tnum">
        {formatClock(now)}
      </span>
    </span>
  );

  return (
    <div className="space-y-4 rise sm:space-y-5">
      <PageHeader
        title="校园地图"
        description={
          role === 'ops'
            ? '区域安全负责人视角：一屏查看区域内所有学校实时态势，点击学校可进入校区地图；支持图层、告警联动与大屏模式。'
            : role === 'safety'
              ? `学校安全负责人视角：仅查看本校「${ownCampus?.schoolName ?? '本校'}」及所属校区，不展示其他学校数据。`
              : `保安视角：仅查看本人所属校区「${campus?.shortName ?? '所属校区'}」，不展示其他学校数据。`
        }
      >
        {scopeBadge}
        {canSwitchSchools || visibleCampuses.length > 1
          ? campusSwitch(false)
          : null}
        {styleToggle(false)}
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-1.5"
          onClick={() => setFullscreen(true)}
        >
          <Maximize2 className="size-3.5" />
          大屏模式
        </Button>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="space-y-4">
          <Panel
            title={
              scopeAll ? (
                <>
                  <span className="sm:hidden">全域总览 · {visibleSchoolCount} 所学校</span>
                  <span className="hidden sm:inline">
                    全域总览 · {visibleSchoolCount} 所学校 / {visibleCampuses.length} 个校区
                  </span>
                </>
              ) : (
                <>
                  <span className="sm:hidden">
                    {campus?.shortName ?? ''} · 实时态势地图
                  </span>
                  <span className="hidden sm:inline">
                    {campus?.name ?? ''} · 实时态势地图
                  </span>
                </>
              )
            }
            subtitle={
              scopeAll
                ? '高德地图底图 · 实时展示所有学校范围与状态；点击学校区域或标签进入校区地图'
                : '高德地图底图 · 区域状态随告警、设备、保安与巡逻数据实时变化（演示点位）'
            }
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
                  {scopeAll ? '点击学校进入校区地图' : '点击点位看详情'}
                </span>
              )
            }
            bodyClassName="p-3"
          >
            {mapElement()}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 px-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                区域正常
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-500" />
                需关注
              </span>
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-red-500" />
                告警中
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
          {scopeAll ? (
            <>
              <Panel
                title="学校范围"
                subtitle={`区域安全负责人可查看全部 ${visibleSchoolCount} 所学校`}
              >
                <ul className="divide-y divide-border">
                  {overviewItems.map((item) => {
                    const style = regionStatusStyle[item.status];
                    return (
                      <li key={item.campusId}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-2.5 px-4 py-3 text-left transition-colors hover:bg-accent/40"
                          onClick={() => switchCampus(item.campusId)}
                        >
                          <span
                            className={cn('size-2 shrink-0 rounded-full', style.dot)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-medium">
                              {item.schoolName}
                              {item.shortName !== item.schoolName ? (
                                <span className="font-normal text-muted-foreground">
                                  {' '}
                                  · {item.shortName}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-muted-foreground">
                              告警 {item.activeEvents} · 设备 {item.onlineDevices}/
                              {item.totalDevices} · 保安 {item.onlineGuards}/
                              {item.totalGuards}
                            </span>
                          </span>
                          <span className={cn('shrink-0 text-[11px]', style.text)}>
                            {item.statusLabel}
                          </span>
                          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="border-t border-border px-4 py-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  <Layers className="mr-1 inline size-3.5 text-primary" />
                  点击学校进入校区地图查看楼栋、告警、设备、保安与巡逻点位；学校安全负责人仅可查看本校。
                </div>
              </Panel>

              <Panel
                title="全域态势"
                subtitle="所有学校汇总，点击告警可定位到对应学校"
              >
                <div className="grid grid-cols-2 gap-2 px-4 pt-4">
                  <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
                    <p className="text-lg font-semibold tnum text-status-l3">
                      {activeEvents.length}
                    </p>
                    <p className="text-[10px] text-muted-foreground">进行中告警</p>
                  </div>
                  <div className="rounded-md border border-border bg-muted/30 px-2.5 py-2">
                    <p className="text-lg font-semibold tnum text-amber-600">
                      {watchRegionCount}
                    </p>
                    <p className="text-[10px] text-muted-foreground">需关注区域</p>
                  </div>
                </div>
                <div className="p-4">
                  <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                    各学校进行中的告警
                  </p>
                  {activeEvents.length > 0 ? (
                    <ul className="space-y-1.5">
                      {activeEvents.slice(0, 6).map((event) => {
                        const campusName =
                          campuses.find((item) => item.id === event.campusId)
                            ?.shortName ?? event.campusId;
                        return (
                          <li key={event.id}>
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-left text-xs hover:border-primary/40 hover:bg-primary/[0.04]"
                              onClick={() => focusEvent(event.id)}
                            >
                              <LevelBadge level={event.level} compact />
                              <span className="min-w-0 flex-1 truncate">
                                {campusName} · {event.buildingName} · {event.areaName}
                              </span>
                              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                      当前所有学校都没有进行中的告警。
                    </p>
                  )}
                </div>
              </Panel>
            </>
          ) : (
            <>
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
                  图层开关只影响地图上的点位，不影响告警中心和数据统计。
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
            </>
          )}
        </aside>
      </div>

      {fullscreen
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex flex-col bg-[#050c17] text-slate-100">
              <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-cyan-400/20 bg-[#071322]/95 px-4 lg:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
                    <ShieldAlert className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-semibold tracking-wide text-cyan-50">
                      校园安防智能预警大屏
                    </p>
                    <p className="truncate text-[11px] text-cyan-200/60">
                      {scopeAll
                        ? `全域总览 · ${visibleSchoolCount} 所学校 / ${visibleCampuses.length} 个校区 · 区域状态实时联动`
                        : `${campus?.name ?? ''} · 区域状态实时联动`}
                    </p>
                  </div>
                </div>
                <div className="hidden items-center gap-2 rounded-md border border-cyan-400/15 bg-cyan-400/[0.06] px-3 py-1.5 text-xs text-cyan-100/90 md:flex">
                  {liveClock}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {canSwitchSchools || visibleCampuses.length > 1
                    ? campusSwitch(true)
                    : null}
                  {styleToggle(true)}
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 border-cyan-400/30 bg-transparent text-cyan-100 hover:bg-cyan-400/10 hover:text-white"
                    onClick={() => setFullscreen(false)}
                  >
                    <Minimize2 className="size-3.5" />
                    <span className="hidden sm:inline">退出大屏</span>
                  </Button>
                </div>
              </header>

              <div className="relative min-h-0 flex-1 overflow-hidden">
                <div className="absolute inset-0 z-0">{mapElement(true, true)}</div>

                {/* 顶部 KPI 指标 */}
                <div className="absolute left-3 right-3 top-3 z-10 flex gap-2 overflow-x-auto pb-1 lg:left-[280px] lg:right-[320px] lg:justify-center">
                  {[
                    {
                      label: '进行中告警',
                      value: activeEvents.length,
                      suffix: '条',
                      color: 'text-red-300',
                    },
                    {
                      label: '告警区域',
                      value: alertRegionCount,
                      suffix: '个',
                      color: 'text-red-300',
                    },
                    {
                      label: '需关注区域',
                      value: watchRegionCount,
                      suffix: '个',
                      color: 'text-amber-300',
                    },
                    {
                      label: '保安在岗',
                      value: `${onlineGuards}/${campusGuards.length}`,
                      suffix: '',
                      color: 'text-sky-300',
                    },
                    {
                      label: '设备在线',
                      value: `${onlineDevices}/${campusDevices.length}`,
                      suffix: '',
                      color: 'text-emerald-300',
                    },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="min-w-[104px] shrink-0 rounded-lg border border-cyan-400/20 bg-[#071322]/85 px-3 py-2 shadow-lg backdrop-blur-md"
                    >
                      <p className="text-[10px] text-cyan-200/60">{kpi.label}</p>
                      <p
                        className={cn(
                          'mt-0.5 text-[20px] font-semibold leading-tight tnum',
                          kpi.color,
                        )}
                      >
                        {kpi.value}
                        {kpi.suffix ? (
                          <span className="ml-0.5 text-[11px] font-normal text-cyan-200/60">
                            {kpi.suffix}
                          </span>
                        ) : null}
                      </p>
                    </div>
                  ))}
                </div>

                {/* 左侧：区域实时状态 */}
                <aside className="absolute bottom-3 left-3 top-[88px] z-10 hidden w-[260px] flex-col overflow-hidden rounded-xl border border-cyan-400/20 bg-[#071322]/88 shadow-2xl backdrop-blur-md lg:flex">
                  <div className="flex items-center justify-between border-b border-cyan-400/15 px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-50">
                      <Activity className="size-3.5 text-cyan-300" />
                      {scopeAll ? '学校实时状态' : '区域实时状态'}
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-cyan-200/65">
                      <span className="flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-emerald-400" />
                        正常
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-amber-400" />
                        关注
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="size-1.5 rounded-full bg-red-400" />
                        告警
                      </span>
                    </div>
                  </div>
                  {scopeAll ? (
                    <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
                      {overviewItems.map((item) => {
                        const style = regionStatusStyle[item.status];
                        return (
                          <li key={item.campusId}>
                            <button
                              type="button"
                              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:border-cyan-400/30 hover:bg-cyan-400/[0.06]"
                              onClick={() => switchCampus(item.campusId)}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    'size-2 shrink-0 rounded-full',
                                    style.dot,
                                  )}
                                />
                                <span className="min-w-0 flex-1 truncate text-xs font-medium text-cyan-50">
                                  {item.schoolName}
                                  {item.shortName !== item.schoolName ? (
                                    <span className="text-cyan-200/60">
                                      {' '}
                                      · {item.shortName}
                                    </span>
                                  ) : null}
                                </span>
                                <span
                                  className={cn(
                                    'rounded-full border px-1.5 py-0.5 text-[9px] font-medium',
                                    style.chip,
                                  )}
                                >
                                  {item.statusLabel}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-cyan-200/60">
                                <span>告警 {item.activeEvents}</span>
                                <span>
                                  设备 {item.onlineDevices}/{item.totalDevices}
                                </span>
                                <span>
                                  保安 {item.onlineGuards}/{item.totalGuards}
                                </span>
                                <span className="text-cyan-300/70">
                                  点击进入校区
                                </span>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
                      {regionStatuses.map((item) => {
                        const active =
                          selected?.kind === 'building' &&
                          selected.buildingId === item.buildingId;
                        const style = regionStatusStyle[item.status];
                        return (
                          <li key={item.buildingId}>
                            <button
                              type="button"
                              className={cn(
                                'w-full rounded-lg border px-2.5 py-2 text-left transition-colors',
                                active
                                  ? 'border-cyan-400/60 bg-cyan-400/10'
                                  : 'border-white/[0.06] bg-white/[0.03] hover:border-cyan-400/30 hover:bg-cyan-400/[0.06]',
                              )}
                              onClick={() =>
                                setSelected({
                                  kind: 'building',
                                  buildingId: item.buildingId,
                                })
                              }
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    'size-2 shrink-0 rounded-full',
                                    style.dot,
                                  )}
                                />
                                <span className="min-w-0 flex-1 truncate text-xs font-medium text-cyan-50">
                                  {item.buildingName}
                                </span>
                                <span
                                  className={cn(
                                    'rounded-full border px-1.5 py-0.5 text-[9px] font-medium',
                                    style.chip,
                                  )}
                                >
                                  {item.statusLabel}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-cyan-200/60">
                                <span>告警 {item.activeEvents}</span>
                                <span>
                                  设备 {item.onlineDevices}/{item.totalDevices}
                                </span>
                                <span>
                                  保安 {item.onlineGuards}/{item.totalGuards}
                                </span>
                                {item.missedPoints > 0 ? (
                                  <span className="text-red-300">
                                    超时未打卡 {item.missedPoints}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </aside>

                {/* 小屏：区域状态横向条 */}
                <div className="absolute left-3 right-3 top-[88px] z-10 flex gap-2 overflow-x-auto pb-1 lg:hidden">
                  {scopeAll
                    ? overviewItems.map((item) => {
                        const style = regionStatusStyle[item.status];
                        return (
                          <button
                            key={item.campusId}
                            type="button"
                            className="flex shrink-0 items-center gap-1.5 rounded-full border border-cyan-400/20 bg-[#071322]/85 px-2.5 py-1 text-[11px] text-cyan-100/85 backdrop-blur-md"
                            onClick={() => switchCampus(item.campusId)}
                          >
                            <span
                              className={cn('size-1.5 rounded-full', style.dot)}
                            />
                            {item.shortName}
                            <span className={cn('text-[10px]', style.text)}>
                              {item.statusLabel}
                            </span>
                          </button>
                        );
                      })
                    : regionStatuses.map((item) => {
                        const style = regionStatusStyle[item.status];
                        const active =
                          selected?.kind === 'building' &&
                          selected.buildingId === item.buildingId;
                        return (
                          <button
                            key={item.buildingId}
                            type="button"
                            className={cn(
                              'flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] backdrop-blur-md',
                              active
                                ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-50'
                                : 'border-cyan-400/20 bg-[#071322]/85 text-cyan-100/85',
                            )}
                            onClick={() =>
                              setSelected({
                                kind: 'building',
                                buildingId: item.buildingId,
                              })
                            }
                          >
                            <span
                              className={cn('size-1.5 rounded-full', style.dot)}
                            />
                            {item.buildingName}
                            <span className={cn('text-[10px]', style.text)}>
                              {item.statusLabel}
                            </span>
                          </button>
                        );
                      })}
                </div>

                {/* 右侧：告警 / 详情 */}
                <aside className="absolute bottom-3 right-3 top-3 z-10 hidden w-[300px] flex-col overflow-hidden rounded-xl border border-cyan-400/20 bg-[#071322]/88 shadow-2xl backdrop-blur-md lg:flex">
                  {selected ? (
                    <>
                      <div className="flex items-center justify-between border-b border-cyan-400/15 px-3 py-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-cyan-50">
                          <MapPin className="size-3.5 text-cyan-300" />
                          {detailTitle}
                        </span>
                        <span className="text-[10px] text-cyan-200/55">
                          点地图空白处返回
                        </span>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto bg-card text-card-foreground">
                        {renderDetail()}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border-b border-cyan-400/15 px-3 py-2.5">
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-cyan-50">
                          <Siren className="size-3.5 text-red-300" />
                          实时告警
                        </span>
                        <span className="text-[10px] text-cyan-200/60">
                          共 {activeEvents.length} 条进行中
                        </span>
                      </div>
                      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
                        {activeEvents.length === 0 ? (
                          <p className="rounded-lg border border-dashed border-cyan-400/20 px-3 py-5 text-center text-[11px] text-cyan-200/55">
                            当前没有进行中的告警
                          </p>
                        ) : (
                          activeEvents.map((event) => (
                            <button
                              key={event.id}
                              type="button"
                              className="w-full rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-2 text-left transition-colors hover:border-cyan-400/35 hover:bg-cyan-400/[0.06]"
                              onClick={() => focusEvent(event.id)}
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className={cn(
                                    'rounded px-1.5 py-0.5 text-[9px] font-bold text-white',
                                    event.level === 'L3'
                                      ? 'bg-red-500'
                                      : event.level === 'L2'
                                        ? 'bg-amber-500'
                                        : 'bg-blue-500',
                                  )}
                                >
                                  {event.level}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-xs font-medium text-cyan-50">
                                  {scopeAll
                                    ? `${campuses.find((item) => item.id === event.campusId)?.shortName ?? ''} · `
                                    : ''}
                                  {event.buildingName} · {event.areaName}
                                </span>
                                <ChevronRight className="size-3.5 shrink-0 text-cyan-200/45" />
                              </div>
                              <p className="mt-1 truncate text-[10px] text-cyan-200/60">
                                {scopeAll
                                  ? `${campuses.find((item) => item.id === event.campusId)?.schoolName ?? ''} · `
                                  : ''}
                                {TYPE_PLAIN[event.type]} ·{' '}
                                {new Date(event.createdAt).toLocaleTimeString(
                                  'zh-CN',
                                  { hour: '2-digit', minute: '2-digit' },
                                )}
                              </p>
                            </button>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </aside>

                {/* 小屏详情卡片 */}
                {selected ? (
                  <div className="absolute bottom-16 left-3 right-3 z-20 max-h-[45vh] overflow-y-auto rounded-xl bg-card text-card-foreground shadow-2xl lg:hidden">
                    {renderDetail()}
                  </div>
                ) : null}

                {/* 底部图层与图例 */}
                <div className="absolute bottom-3 left-3 right-3 z-10 flex justify-center lg:left-[280px] lg:right-[320px]">
                  <div className="flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-cyan-400/20 bg-[#071322]/90 px-2 py-1.5 shadow-2xl backdrop-blur-md">
                    {scopeAll ? (
                      <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-cyan-400/10 px-2.5 py-1 text-[11px] text-cyan-100/85">
                        全域总览 · 点击学校进入校区后可切换点位图层
                      </span>
                    ) : (
                      LAYER_META.map((meta) => {
                        const on = layers[meta.key];
                        return (
                          <button
                            key={meta.key}
                            type="button"
                            className={cn(
                              'flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition-colors',
                              on
                                ? 'bg-cyan-400/15 text-cyan-50'
                                : 'text-cyan-200/45 hover:text-cyan-100',
                            )}
                            onClick={() => toggleLayer(meta.key)}
                          >
                            <span
                              className={cn(
                                'size-1.5 rounded-full',
                                meta.color,
                                on ? 'opacity-100' : 'opacity-35',
                              )}
                            />
                            {meta.label}
                            <span className="text-[10px] opacity-70 tnum">
                              {layerCounts[meta.key]}
                            </span>
                          </button>
                        );
                      })
                    )}
                    <span className="mx-1 h-4 w-px shrink-0 bg-cyan-400/20" />
                    <span className="flex shrink-0 items-center gap-1 text-[10px] text-cyan-200/65">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      正常
                      <span className="ml-1.5 size-1.5 rounded-full bg-amber-400" />
                      关注
                      <span className="ml-1.5 size-1.5 rounded-full bg-red-400" />
                      告警
                    </span>
                  </div>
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
