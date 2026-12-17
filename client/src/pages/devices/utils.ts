import type {
  Campus,
  DeviceStatus,
  DeviceType,
  SecurityDevice,
} from '@/store/types';

export type WorkOrderStatus = NonNullable<SecurityDevice['workOrder']>['status'];

export const DEVICE_TYPE_LABELS: Record<DeviceType, string> = {
  camera: '摄像头',
  smoke: '烟感',
  temp: '温感',
  ir: '红外测温',
  broadcast: '广播声光',
  manual: '手动报警按钮',
};

export type DeviceGroupKey = 'camera' | 'sensor' | 'alarm';

export interface DeviceGroup {
  key: DeviceGroupKey;
  label: string;
  types: DeviceType[];
}

export const DEVICE_GROUPS: DeviceGroup[] = [
  { key: 'camera', label: '摄像头', types: ['camera'] },
  { key: 'sensor', label: '烟感温感红外', types: ['smoke', 'temp', 'ir'] },
  { key: 'alarm', label: '广播声光', types: ['broadcast', 'manual'] },
];

export const isDeviceGroupValue = (value: string): value is 'all' | DeviceGroupKey =>
  value === 'all' || DEVICE_GROUPS.some((group) => group.key === value);

export const isDeviceStatusValue = (
  value: string,
): value is 'all' | DeviceStatus =>
  value === 'all' ||
  value === 'online' ||
  value === 'offline' ||
  value === 'occluded';

export const DEVICE_STATUS_LABELS: Record<DeviceStatus, string> = {
  online: '在线',
  offline: '离线',
  occluded: '遮挡',
};

export const WORK_ORDER_STATUS_LABELS: Record<WorkOrderStatus, string> = {
  open: '待处理',
  processing: '处理中',
  done: '已完成',
};

export const WORK_ORDER_STATUS_STYLES: Record<WorkOrderStatus, string> = {
  open: 'border-status-pending/40 bg-status-pending/10 text-status-pending',
  processing: 'border-info/40 bg-info/10 text-info',
  done: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
};

export const isAbnormal = (status: DeviceStatus): boolean => status !== 'online';

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatRelative = (value: string): string => {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '—';
  const diffMs = Date.now() - time;
  if (diffMs < 60000) return '刚刚';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const formatDateTime = (value: string): string => {
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '—';
  const date = new Date(time);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
};

export const describeLocation = (
  device: SecurityDevice,
  campuses: Campus[],
): string => {
  const campus = campuses.find((item) => item.id === device.campusId);
  const building = campus?.buildings.find(
    (item) => item.id === device.buildingId,
  );
  return [
    campus?.shortName ?? device.campusId,
    building?.name ?? device.buildingId,
    device.areaName,
  ].join(' · ');
};
