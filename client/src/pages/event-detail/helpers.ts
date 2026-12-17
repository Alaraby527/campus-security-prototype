import type { EventType } from '@/store/types';

export type DetectionTone =
  | 'fire'
  | 'smoke'
  | 'crowd'
  | 'fall'
  | 'guard'
  | 'health'
  | 'vehicle'
  | 'conflict';

const pad = (value: number): string => String(value).padStart(2, '0');

export const clockOf = (iso: string): string => {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const dateOf = (iso: string): string => {
  const date = new Date(iso);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const dateTimeOf = (iso: string): string => {
  const date = new Date(iso);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const detectionToneOf = (type: EventType): DetectionTone => {
  switch (type) {
    case 'fire':
      return 'fire';
    case 'smoke':
      return 'smoke';
    case 'fall':
      return 'fall';
    case 'guard_sleep':
    case 'guard_phone':
    case 'guard_absent':
      return 'guard';
    case 'health_risk':
      return 'health';
    case 'vehicle_intrusion':
    case 'vehicle_speed':
      return 'vehicle';
    case 'conflict':
    case 'intrusion':
      return 'conflict';
    default:
      return 'crowd';
  }
};
