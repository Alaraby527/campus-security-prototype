import React from 'react';
import {
  BellRing,
  CheckCircle2,
  Cctv,
  ClipboardList,
  CloudFog,
  SearchX,
  Thermometer,
  Volume2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { DeviceStatusDot } from '@/components/security/badges';
import { EmptyState } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import type {
  Campus,
  DeviceStatus,
  DeviceType,
  SecurityDevice,
} from '@/store/types';

import {
  DEVICE_TYPE_LABELS,
  WORK_ORDER_STATUS_LABELS,
  WORK_ORDER_STATUS_STYLES,
  describeLocation,
  formatDateTime,
  formatRelative,
} from './utils';

const ROW_TONES: Record<DeviceStatus, string> = {
  online: 'border-l-transparent',
  offline: 'border-l-status-offline bg-status-offline/[0.05]',
  occluded: 'border-l-status-l2 bg-status-l2/[0.05]',
};

const DEVICE_ICONS: Record<DeviceType, React.FC<{ className?: string }>> = {
  camera: Cctv,
  smoke: CloudFog,
  temp: Thermometer,
  ir: Thermometer,
  broadcast: Volume2,
  manual: BellRing,
};

interface DeviceListProps {
  devices: SecurityDevice[];
  campuses: Campus[];
  onCreateWorkOrder: (deviceId: string) => void;
  onResolveWorkOrder: (deviceId: string) => void;
  onResetFilters: () => void;
}

const WorkOrderCell: React.FC<{
  device: SecurityDevice;
  onCreateWorkOrder: (deviceId: string) => void;
  onResolveWorkOrder: (deviceId: string) => void;
}> = ({ device, onCreateWorkOrder, onResolveWorkOrder }) => {
  const workOrder = device.workOrder;
  if (!workOrder) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={() => onCreateWorkOrder(device.id)}
      >
        <ClipboardList className="size-3.5 text-status-l2" />
        创建运维工单
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-1.5 rounded-md border border-border bg-muted/30 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] text-foreground tnum">{workOrder.id}</span>
        <span
          className={cn(
            'rounded-sm border px-1.5 py-0.5 text-[10px]',
            WORK_ORDER_STATUS_STYLES[workOrder.status],
          )}
        >
          {WORK_ORDER_STATUS_LABELS[workOrder.status]}
        </span>
      </div>
      <p className="text-[10px] leading-relaxed text-muted-foreground">
        {workOrder.owner} · 创建于{' '}
        <span className="tnum">{formatDateTime(workOrder.createdAt)}</span>
      </p>
      {workOrder.status === 'done' ? (
        <span className="inline-flex items-center gap-1 text-[11px] text-status-closed">
          <CheckCircle2 className="size-3.5" />
          已完成销单
        </span>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="self-start"
          onClick={() => onResolveWorkOrder(device.id)}
        >
          标记完成
        </Button>
      )}
    </div>
  );
};

const DeviceRow: React.FC<{
  device: SecurityDevice;
  campuses: Campus[];
  onCreateWorkOrder: (deviceId: string) => void;
  onResolveWorkOrder: (deviceId: string) => void;
}> = ({ device, campuses, onCreateWorkOrder, onResolveWorkOrder }) => {
  const Icon = DEVICE_ICONS[device.type];
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-x-3 gap-y-2 border-l-2 px-4 py-3 transition-colors md:grid-cols-[minmax(0,1.6fr)_110px_130px_minmax(0,1.15fr)] md:items-center md:gap-3',
        ROW_TONES[device.status],
        'hover:bg-accent/40',
      )}
    >
      <div className="col-span-2 min-w-0 md:col-span-1">
        <div className="flex flex-wrap items-center gap-2">
          <Icon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground tnum">
            {device.code}
          </span>
          <span className="truncate text-[13px] font-medium">{device.name}</span>
          <span className="text-[10px] text-muted-foreground">
            {DEVICE_TYPE_LABELS[device.type]}
          </span>
        </div>
        <p className="mt-1 truncate text-[11px] text-muted-foreground">
          {describeLocation(device, campuses)}
        </p>
      </div>
      <div>
        <DeviceStatusDot status={device.status} withLabel />
      </div>
      <div className="text-right text-[11px] text-muted-foreground md:text-left">
        最后在线{' '}
        <span className="tnum" title={formatDateTime(device.lastSeen)}>
          {formatRelative(device.lastSeen)}
        </span>
      </div>
      <div className="col-span-2 flex md:col-span-1 md:justify-end">
        <WorkOrderCell
          device={device}
          onCreateWorkOrder={onCreateWorkOrder}
          onResolveWorkOrder={onResolveWorkOrder}
        />
      </div>
    </div>
  );
};

export const DeviceList: React.FC<DeviceListProps> = ({
  devices,
  campuses,
  onCreateWorkOrder,
  onResolveWorkOrder,
  onResetFilters,
}) => {
  if (devices.length === 0) {
    return (
      <EmptyState
        icon={<SearchX className="size-4" />}
        title="没有匹配的设备"
        description="当前筛选条件下暂无设备，可切换校区、状态或清空搜索关键词后重试。"
        action={
          <Button size="sm" variant="outline" onClick={onResetFilters}>
            清空筛选
          </Button>
        }
      />
    );
  }

  return (
    <div>
      <div className="hidden grid-cols-[minmax(0,1.6fr)_110px_130px_minmax(0,1.15fr)] gap-3 border-b border-border bg-muted/20 px-4 py-2 text-[12px] text-muted-foreground md:grid">
        <span>设备 / 位置</span>
        <span>状态</span>
        <span>最后在线</span>
        <span className="text-right">运维工单</span>
      </div>
      <div className="divide-y divide-border">
        {devices.map((device) => (
          <DeviceRow
            key={device.id}
            device={device}
            campuses={campuses}
            onCreateWorkOrder={onCreateWorkOrder}
            onResolveWorkOrder={onResolveWorkOrder}
          />
        ))}
      </div>
    </div>
  );
};
