import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

import { PageHeader } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { useAppStore } from '@/store/app-store';
import type {
  AlarmLevel,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';
import { CameraWall } from './camera-wall';
import { DeviceStatusColumn } from './device-status-column';
import { MonitorFilters } from './monitor-filters';
import { MonitorStatusStrip } from './monitor-status-strip';
import {
  buildCameraTiles,
  formatClock,
  formatDateLabel,
  isActiveEvent,
  LEVEL_RANK,
  type CameraTile,
} from './utils';

const ALL = 'all';

const MonitorPage: React.FC = () => {
  const { state, campuses, setActiveCampus } = useAppStore();
  const now: number = useNow(1000);
  const [buildingId, setBuildingId] = useState<string>(ALL);
  const [areaName, setAreaName] = useState<string>(ALL);
  const [privacyMask, setPrivacyMask] = useState<boolean>(true);

  const activeCampusId: string = state.activeCampusId;

  const buildingNameById = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    campuses.forEach((campus) => {
      campus.buildings.forEach((building) => {
        map[building.id] = building.name;
      });
    });
    return map;
  }, [campuses]);

  const campusOptions = useMemo<{ id: string; label: string }[]>(
    () => [
      { id: ALL, label: '全部校区' },
      ...campuses.map((campus) => ({
        id: campus.id,
        label: campus.shortName,
      })),
    ],
    [campuses],
  );

  const buildingOptions = useMemo<{ id: string; label: string }[]>(() => {
    const campusList =
      activeCampusId === ALL
        ? campuses
        : campuses.filter((campus) => campus.id === activeCampusId);
    return campusList.flatMap((campus) =>
      campus.buildings.map((building) => ({
        id: building.id,
        label:
          activeCampusId === ALL
            ? `${campus.shortName} · ${building.name}`
            : building.name,
      })),
    );
  }, [campuses, activeCampusId]);

  /** 校区 + 楼栋范围内的设备（不含区域筛选，用于推导区域 chip） */
  const scopeDevices = useMemo<SecurityDevice[]>(
    () =>
      state.devices.filter(
        (device: SecurityDevice) =>
          (activeCampusId === ALL || device.campusId === activeCampusId) &&
          (buildingId === ALL || device.buildingId === buildingId),
      ),
    [state.devices, activeCampusId, buildingId],
  );

  const areaOptions = useMemo<string[]>(() => {
    const names = new Set<string>();
    scopeDevices.forEach((device: SecurityDevice) => names.add(device.areaName));
    state.events
      .filter(
        (event: SecurityEvent) =>
          (activeCampusId === ALL || event.campusId === activeCampusId) &&
          (buildingId === ALL || event.buildingId === buildingId),
      )
      .forEach((event: SecurityEvent) => names.add(event.areaName));
    return Array.from(names).sort((a: string, b: string) => a.localeCompare(b, 'zh-Hans-CN'));
  }, [scopeDevices, state.events, activeCampusId, buildingId]);

  const scopedDevices = useMemo<SecurityDevice[]>(
    () =>
      areaName === ALL
        ? scopeDevices
        : scopeDevices.filter(
            (device: SecurityDevice) => device.areaName === areaName,
          ),
    [scopeDevices, areaName],
  );

  const scopedActiveEvents = useMemo<SecurityEvent[]>(
    () =>
      state.events
        .filter(
          (event: SecurityEvent) =>
            isActiveEvent(event) &&
            (activeCampusId === ALL || event.campusId === activeCampusId) &&
            (buildingId === ALL || event.buildingId === buildingId) &&
            (areaName === ALL || event.areaName === areaName),
        )
        .sort(
          (a: SecurityEvent, b: SecurityEvent) =>
            LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [state.events, activeCampusId, buildingId, areaName],
  );

  const tiles = useMemo<CameraTile[]>(
    () => buildCameraTiles(scopedDevices, scopedActiveEvents, buildingNameById),
    [scopedDevices, scopedActiveEvents, buildingNameById],
  );

  const deviceUnits = useMemo<SecurityDevice[]>(
    () =>
      scopedDevices.filter(
        (device: SecurityDevice) =>
          device.type === 'smoke' ||
          device.type === 'temp' ||
          device.type === 'ir' ||
          device.type === 'manual',
      ),
    [scopedDevices],
  );

  const onlineCameras = tiles.filter(
    (tile: CameraTile) => tile.status === 'online',
  ).length;

  const pendingCount = scopedActiveEvents.filter(
    (event: SecurityEvent) =>
      event.status === 'pending' || event.status === 'observing',
  ).length;
  const dispatchedCount = scopedActiveEvents.filter(
    (event: SecurityEvent) => event.status === 'dispatched',
  ).length;

  const topLevel: AlarmLevel | undefined = scopedActiveEvents.length
    ? scopedActiveEvents[0].level
    : undefined;
  const l3Event: SecurityEvent | undefined = scopedActiveEvents.find(
    (event: SecurityEvent) => event.level === 'L3',
  );

  const handleCampusChange = (campusId: string): void => {
    setActiveCampus(campusId);
    setBuildingId(ALL);
    setAreaName(ALL);
  };

  const handleBuildingChange = (nextBuildingId: string): void => {
    setBuildingId(nextBuildingId);
    setAreaName(ALL);
  };

  const handleReset = (): void => {
    setBuildingId(ALL);
    setAreaName(ALL);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="实时监控"
        description="看各处的摄像头画面和消防设备，有情况会标出来。"
      >
        <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-status-online" />
          实时接入
        </span>
        <Button asChild size="sm" variant="outline">
          <Link to="/alerts">
            查看全部告警
            <ArrowUpRight />
          </Link>
        </Button>
      </PageHeader>

      <div className="space-y-4">
        <MonitorStatusStrip
          clock={formatClock(now)}
          dateLabel={formatDateLabel(now)}
          onlineCameras={onlineCameras}
          totalCameras={tiles.length}
          activeCount={scopedActiveEvents.length}
          pendingCount={pendingCount}
          dispatchedCount={dispatchedCount}
          topLevel={topLevel}
          l3Event={l3Event}
        />

        <MonitorFilters
          campusOptions={campusOptions}
          activeCampusId={activeCampusId}
          onCampusChange={handleCampusChange}
          buildingOptions={buildingOptions}
          buildingId={buildingId}
          onBuildingChange={handleBuildingChange}
          areaOptions={areaOptions}
          areaName={areaName}
          onAreaChange={setAreaName}
          visibleCameras={tiles.length}
          visibleDevices={deviceUnits.length}
        />

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <CameraWall
            tiles={tiles}
            timestamp={formatClock(now)}
            privacyMask={privacyMask}
            onTogglePrivacyMask={() => setPrivacyMask((value) => !value)}
            onReset={handleReset}
          />
          <DeviceStatusColumn
            devices={deviceUnits}
            buildingNameById={buildingNameById}
          />
        </div>
      </div>
    </div>
  );
};

export default MonitorPage;
