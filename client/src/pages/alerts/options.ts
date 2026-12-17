import type { AlarmLevel, EventStatus, EventType } from '@/store/types';

export const LEVEL_ORDER: AlarmLevel[] = ['L1', 'L2', 'L3'];

export const TYPE_ORDER: EventType[] = [
  'fire',
  'smoke',
  'crowd',
  'fall',
  'intrusion',
  'device',
];

export const STATUS_ORDER: EventStatus[] = [
  'pending',
  'observing',
  'dispatched',
  'cleared',
  'closed',
  'false_alarm',
];
