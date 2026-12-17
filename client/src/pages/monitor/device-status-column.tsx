import React, { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';

import { DeviceStatusDot } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import type { DeviceStatus, DeviceType, SecurityDevice } from '@/store/types';

const GROUPS: { type: DeviceType; label: string }[] = [
  { type: 'smoke', label: '烟感' },
  { type: 'temp', label: '温感' },
  { type: 'ir', label: '红外测温' },
  { type: 'manual', label: '手动报警' },
];

interface DeviceStatusColumnProps {
  devices: SecurityDevice[];
  buildingNameById: Record<string, string>;
}

export const DeviceStatusColumn: React.FC<DeviceStatusColumnProps> = ({
  devices,
  buildingNameById,
}) => {
  const stats = useMemo(() => {
    let online = 0;
    let offline = 0;
    let occluded = 0;
    devices.forEach((device: SecurityDevice) => {
      if (device.status === 'online') online += 1;
      else if (device.status === 'offline') offline += 1;
      else occluded += 1;
    });
    return { online, offline, occluded };
  }, [devices]);

  return (
    <Panel
      title="设备状态"
      subtitle="烟感 / 温感 / 红外测温 / 手动报警"
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          共 {devices.length} 台
        </span>
      }
      bodyClassName="flex flex-col"
    >
      <div className="grid grid-cols-3 divide-x divide-border/60 border-b border-border">
        <StatCell label="在线" value={stats.online} tone="text-status-online" />
        <StatCell label="离线" value={stats.offline} tone="text-status-offline" />
        <StatCell label="遮挡" value={stats.occluded} tone="text-status-l2" />
      </div>

      {devices.length === 0 ? (
        <EmptyState
          icon={<AlertTriangle className="size-5" />}
          title="当前筛选下没有设备"
          description="切换校区、楼栋或区域查看烟感、温感与手动报警设备。"
        />
      ) : (
        <div className="divide-y divide-border/70">
          {GROUPS.map((group: { type: DeviceType; label: string }) => {
            const groupDevices = devices.filter(
              (device: SecurityDevice) => device.type === group.type,
            );
            return (
              <div key={group.type} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-medium">{group.label}</p>
                  <span className="text-[11px] text-muted-foreground tnum">
                    {groupDevices.length}
                  </span>
                </div>
                {groupDevices.length === 0 ? (
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    该区域无{group.label}设备
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {groupDevices.map((device: SecurityDevice) => (
                      <DeviceRow
                        key={device.id}
                        device={device}
                        buildingName={buildingNameById[device.buildingId] ?? ''}
                      />
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
};

const StatCell: React.FC<{ label: string; value: number; tone: string }> = ({
  label,
  value,
  tone,
}) => (
  <div className="px-3 py-2.5 text-center">
    <p className="text-[11px] text-muted-foreground">{label}</p>
    <p className={cn('tnum mt-0.5 text-[18px] font-semibold leading-none', tone)}>
      {value}
    </p>
  </div>
);

const OFFLINE_COPY: Record<DeviceStatus, string> = {
  online: '',
  offline: '设备离线，已通知运维',
  occluded: '画面遮挡，已通知运维',
};

const DeviceRow: React.FC<{
  device: SecurityDevice;
  buildingName: string;
}> = ({ device, buildingName }) => {
  const warning = OFFLINE_COPY[device.status];

  return (
    <li className="rounded-sm border border-border/70 bg-muted/25 px-2.5 py-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[12px]">{device.name}</p>
          <p className="truncate text-[10px] text-muted-foreground">
            {buildingName ? `${buildingName} · ` : ''}
            {device.areaName}
            <span className="mx-1">·</span>
            <span className="tnum">{device.code}</span>
          </p>
        </div>
        <DeviceStatusDot status={device.status} withLabel />
      </div>
      {warning ? (
        <p className="mt-1.5 flex items-center gap-1 rounded-sm border border-status-l2/35 bg-status-l2/10 px-1.5 py-0.5 text-[10px] text-status-l2">
          <AlertTriangle className="size-3" />
          {warning}
        </p>
      ) : null}
    </li>
  );
};
