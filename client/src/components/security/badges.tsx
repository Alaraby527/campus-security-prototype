import React from 'react';
import {
  CameraOff,
  CloudFog,
  Flame,
  PersonStanding,
  ShieldAlert,
  Users,
  Smartphone,
  Moon,
  UserX,
  HeartPulse,
  Car,
  Gauge,
  Swords,
  CircleHelp,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  LEVEL_LABELS,
  LEVEL_STYLES,
  STATUS_LABELS,
  STATUS_STYLES,
  TYPE_LABELS,
} from '@/store/labels';
import type { AlarmLevel, EventStatus, EventType } from '@/store/types';

export const LevelBadge: React.FC<{
  level: AlarmLevel;
  compact?: boolean;
  className?: string;
}> = ({ level, compact = false, className }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium tnum',
      LEVEL_STYLES[level],
      className,
    )}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {compact ? level : LEVEL_LABELS[level]}
  </span>
);

export const StatusBadge: React.FC<{
  status: EventStatus;
  className?: string;
}> = ({ status, className }) => (
  <span
    className={cn(
      'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
      STATUS_STYLES[status],
      className,
    )}
  >
    {STATUS_LABELS[status]}
  </span>
);

const TYPE_ICONS: Record<EventType, React.FC<{ className?: string }>> = {
  fire: Flame,
  smoke: CloudFog,
  crowd: Users,
  fall: PersonStanding,
  intrusion: ShieldAlert,
  device: CameraOff,
  guard_phone: Smartphone,
  guard_sleep: Moon,
  guard_absent: UserX,
  health_risk: HeartPulse,
  vehicle_intrusion: Car,
  vehicle_speed: Gauge,
  conflict: Swords,
};

export const TypeTag: React.FC<{
  type: EventType;
  className?: string;
}> = ({ type, className }) => {
  const Icon = TYPE_ICONS[type] ?? CircleHelp;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[11px] text-muted-foreground',
        className,
      )}
    >
      <Icon className="size-3.5" />
      {TYPE_LABELS[type] ?? '其他'}
    </span>
  );
};

export const TypeIcon: React.FC<{ type: EventType; className?: string }> = ({
  type,
  className,
}) => {
  const Icon = TYPE_ICONS[type] ?? CircleHelp;
  return <Icon className={cn('size-4', className)} />;
};

export const DeviceStatusDot: React.FC<{
  status: 'online' | 'offline' | 'occluded';
  withLabel?: boolean;
}> = ({ status, withLabel = false }) => {
  const tone =
    status === 'online'
      ? 'bg-status-online'
      : status === 'occluded'
        ? 'bg-status-l2'
        : 'bg-status-offline';
  const label =
    status === 'online' ? '在线' : status === 'occluded' ? '遮挡' : '离线';
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
      <span className={cn('h-1.5 w-1.5 rounded-full', tone)} />
      {withLabel ? label : null}
    </span>
  );
};
