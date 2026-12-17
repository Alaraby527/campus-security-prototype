import { TYPE_LABELS } from '@/store/labels';
import type {
  AlarmLevel,
  DeviceStatus,
  EventStatus,
  SceneKind,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';

export const ACTIVE_STATUSES: EventStatus[] = ['pending', 'observing', 'dispatched'];

export const LEVEL_RANK: Record<AlarmLevel, number> = { L1: 1, L2: 2, L3: 3 };

export const isActiveEvent = (event: SecurityEvent): boolean =>
  ACTIVE_STATUSES.includes(event.status);

const pad = (value: number): string => String(value).padStart(2, '0');

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const formatClock = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const formatDateLabel = (timestamp: number): string => {
  const date = new Date(timestamp);
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  return `${date.getFullYear()}-${month}-${day} ${WEEKDAYS[date.getDay()]}`;
};

const inferScene = (buildingName: string, areaName: string): SceneKind => {
  const text = `${buildingName}${areaName}`;
  if (text.includes('楼梯')) return 'stairs';
  if (text.includes('食堂') || text.includes('后厨') || text.includes('打餐')) return 'canteen';
  if (text.includes('实验') || text.includes('器材') || text.includes('试剂')) return 'lab';
  if (text.includes('门卫室') || text.includes('值班室') || text.includes('值班岗'))
    return 'guard';
  if (text.includes('垃圾') || text.includes('围墙') || text.includes('外围'))
    return 'perimeter';
  if (text.includes('校门') || text.includes('门卫') || text.includes('访客')) return 'gate';
  if (text.includes('操场') || text.includes('跑道') || text.includes('看台')) return 'playground';
  if (text.includes('配电') || text.includes('电缆')) return 'power';
  if (text.includes('宿舍') || text.includes('门厅')) return 'dorm';
  return 'corridor';
};

export type DetectionTone =
  | 'fire'
  | 'smoke'
  | 'crowd'
  | 'fall'
  | 'guard'
  | 'health'
  | 'vehicle'
  | 'conflict';

export interface DetectionView {
  label: string;
  tone: DetectionTone;
  confidence: number;
}

export const buildDetection = (event: SecurityEvent): DetectionView | undefined => {
  const base = { confidence: event.confidence };
  switch (event.type) {
    case 'fire':
      return { label: TYPE_LABELS.fire, tone: 'fire', ...base };
    case 'smoke':
      return { label: TYPE_LABELS.smoke, tone: 'smoke', ...base };
    case 'fall':
      return { label: TYPE_LABELS.fall, tone: 'fall', ...base };
    case 'crowd': {
      const density = event.density;
      return {
        label:
          typeof density === 'number'
            ? `人群 ${density.toFixed(1)} 人/㎡`
            : '人群聚集',
        tone: 'crowd',
        ...base,
      };
    }
    case 'intrusion':
      return { label: '可疑人员闯入', tone: 'conflict', ...base };
    case 'conflict':
      return { label: '人员冲突', tone: 'conflict', ...base };
    case 'guard_sleep':
      return { label: '疑似睡岗', tone: 'guard', ...base };
    case 'guard_phone':
      return { label: '疑似玩手机', tone: 'guard', ...base };
    case 'guard_absent':
      return { label: '岗位无人', tone: 'guard', ...base };
    case 'health_risk':
      return { label: '值守人员身体异常', tone: 'health', ...base };
    case 'vehicle_intrusion':
      return { label: '车辆强行闯入', tone: 'vehicle', ...base };
    case 'vehicle_speed': {
      const speed = (event.triggerReason.match(/(\d+(?:\.\d+)?)\s*km\/?h/i) ?? [])[1];
      return {
        label: speed ? `车辆超速 ${speed} km/h` : '车辆超速',
        tone: 'vehicle',
        ...base,
      };
    }
    case 'device':
      return { label: '设备异常', tone: 'smoke', ...base };
    default:
      return undefined;
  }
};

export interface CameraTile {
  id: string;
  code: string;
  name: string;
  buildingName: string;
  areaName: string;
  status: DeviceStatus;
  scene: SceneKind;
  event?: SecurityEvent;
}

const matchEvent = (
  device: SecurityDevice,
  events: SecurityEvent[],
): SecurityEvent | undefined =>
  events.find((item: SecurityEvent) => item.cameraId === device.code) ??
  events.find(
    (item: SecurityEvent) =>
      item.buildingId === device.buildingId && item.areaName === device.areaName,
  );

export const buildCameraTiles = (
  devices: SecurityDevice[],
  events: SecurityEvent[],
  buildingNameById: Record<string, string>,
): CameraTile[] =>
  devices
    .filter((device: SecurityDevice) => device.type === 'camera')
    .map((device: SecurityDevice) => {
      const buildingName = buildingNameById[device.buildingId] ?? device.areaName;
      return {
        id: device.id,
        code: device.code,
        name: device.name,
        buildingName,
        areaName: device.areaName,
        status: device.status,
        scene: device.scene ?? inferScene(buildingName, device.areaName),
        event: matchEvent(device, events),
      };
    });
