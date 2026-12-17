import type { EventStatus } from '@/store/types';

const pad = (value: number): string => String(value).padStart(2, '0');

export const clockOf = (iso: string): string => {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const dayLabelOf = (time: number): string => {
  const date = new Date(time);
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export const ACTIVE_EVENT_STATUSES: EventStatus[] = [
  'pending',
  'observing',
  'dispatched',
];

export const isActiveEvent = (status: EventStatus): boolean =>
  ACTIVE_EVENT_STATUSES.includes(status);
