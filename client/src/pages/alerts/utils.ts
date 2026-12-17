import type {
  AlarmLevel,
  EmergencyPlan,
  EventStatus,
  EventType,
  SecurityEvent,
} from '@/store/types';

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatClock = (iso: string): string => {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

export const formatDateTime = (iso: string): string => {
  const date = new Date(iso);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  const day = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return sameDay ? `今日 ${clock}` : `${day} ${clock}`;
};

export const elapsedSeconds = (iso: string, now: number): number =>
  Math.max(0, Math.floor((now - new Date(iso).getTime()) / 1000));

export type DetectionTone =
  | 'fire'
  | 'smoke'
  | 'crowd'
  | 'fall'
  | 'guard'
  | 'health'
  | 'vehicle'
  | 'conflict';

const TONE_BY_TYPE: Record<EventType, DetectionTone> = {
  fire: 'fire',
  smoke: 'smoke',
  crowd: 'crowd',
  fall: 'fall',
  intrusion: 'conflict',
  device: 'smoke',
  guard_phone: 'guard',
  guard_sleep: 'guard',
  guard_absent: 'guard',
  health_risk: 'health',
  vehicle_intrusion: 'vehicle',
  vehicle_speed: 'vehicle',
  conflict: 'conflict',
};

export const detectionTone = (type: EventType): DetectionTone => TONE_BY_TYPE[type] ?? 'crowd';

export interface KeyFrame {
  time: string;
  label: string;
}

export const keyFrames = (event: SecurityEvent): KeyFrame[] => {
  const nodes = event.timeline;
  const count = nodes.length;
  if (count === 0) {
    const fallback = formatClock(event.createdAt);
    return [
      { time: fallback, label: '触发时刻' },
      { time: fallback, label: '关键帧' },
    ];
  }
  const first = nodes[Math.max(0, count - 2)];
  const last = nodes[count - 1];
  return [
    { time: first.time, label: first.title },
    { time: last.time, label: last.title },
  ];
};

const planTypeMatches = (planType: EventType, eventType: EventType): boolean => {
  if (planType === eventType) return true;
  if (eventType === 'smoke' && planType === 'fire') return true;
  if (
    ['guard_phone', 'guard_absent', 'health_risk'].includes(eventType) &&
    planType === 'guard_sleep'
  ) {
    return true;
  }
  if (eventType === 'vehicle_speed' && planType === 'vehicle_intrusion') {
    return true;
  }
  return false;
};

export const matchPlan = (
  plans: EmergencyPlan[],
  event: SecurityEvent,
): EmergencyPlan | undefined => {
  const scoped = plans.filter((plan) => plan.campusId === event.campusId);
  return (
    scoped.find(
      (plan) =>
        plan.buildingId === event.buildingId &&
        planTypeMatches(plan.type, event.type),
    ) ??
    scoped.find((plan) => plan.buildingId === event.buildingId) ??
    scoped.find((plan) => planTypeMatches(plan.type, event.type))
  );
};

export interface EventFilters {
  level: 'all' | AlarmLevel;
  type: 'all' | EventType;
  status: 'all' | 'active' | EventStatus;
  keyword: string;
  todayClosed: boolean;
}

export const DEFAULT_FILTERS: EventFilters = {
  level: 'all',
  type: 'all',
  status: 'all',
  keyword: '',
  todayClosed: false,
};

const isTodayIso = (iso: string): boolean => {
  const date = new Date(iso);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
};

export const hasActiveFilters = (filters: EventFilters): boolean =>
  filters.level !== 'all' ||
  filters.type !== 'all' ||
  filters.status !== 'all' ||
  filters.keyword.trim().length > 0 ||
  filters.todayClosed;

export const filterEvents = (
  events: SecurityEvent[],
  filters: EventFilters,
): SecurityEvent[] => {
  const keyword = filters.keyword.trim().toLowerCase();
  return events.filter((event) => {
    if (filters.level !== 'all' && event.level !== filters.level) return false;
    if (filters.type !== 'all' && event.type !== filters.type) return false;
    if (filters.status === 'active') {
      if (!['pending', 'observing', 'dispatched'].includes(event.status)) {
        return false;
      }
    } else if (filters.status !== 'all' && event.status !== filters.status) {
      return false;
    }
    if (filters.todayClosed) {
      const closed = event.status === 'cleared' || event.status === 'closed';
      if (!closed || !isTodayIso(event.createdAt)) return false;
    }
    if (!keyword) return true;
    return [
      event.id,
      event.buildingName,
      event.areaName,
      event.floor,
      event.triggerReason,
    ].some((value) => value.toLowerCase().includes(keyword));
  });
};
