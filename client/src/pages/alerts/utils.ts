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

export const isActiveEvent = (event: SecurityEvent): boolean =>
  event.status === 'pending' ||
  event.status === 'observing' ||
  event.status === 'dispatched';

/** 同位置同类型在此时长内触发的进行中告警，视为同源重复（参考 Alertmanager grouping） */
export const RELATED_WINDOW_MS = 15 * 60 * 1000;

export interface RelatedEventGroup {
  key: string;
  primary: SecurityEvent;
  duplicates: SecurityEvent[];
}

const groupKeyOf = (event: SecurityEvent): string =>
  [event.campusId, event.buildingId, event.areaName, event.type].join('|');

/**
 * 把同校区、同楼栋、同区域、同类型且在 15 分钟内的进行中告警合成一组。
 * 组内第一条（最新）作为主告警，其余收为「同源重复」；已闭环 / 误报事件保持独立。
 */
export const groupRelatedEvents = (
  events: SecurityEvent[],
): RelatedEventGroup[] => {
  const consumed = new Set<string>();
  const groups: RelatedEventGroup[] = [];

  events.forEach((event) => {
    if (consumed.has(event.id)) return;
    consumed.add(event.id);

    if (!isActiveEvent(event)) {
      groups.push({ key: event.id, primary: event, duplicates: [] });
      return;
    }

    const key = groupKeyOf(event);
    const baseTime = new Date(event.createdAt).getTime();
    const duplicates: SecurityEvent[] = [];

    events.forEach((other) => {
      if (consumed.has(other.id) || !isActiveEvent(other)) return;
      if (groupKeyOf(other) !== key) return;
      const delta = Math.abs(new Date(other.createdAt).getTime() - baseTime);
      if (delta > RELATED_WINDOW_MS) return;
      consumed.add(other.id);
      duplicates.push(other);
    });

    groups.push({
      key: `${key}|${event.id}`,
      primary: event,
      duplicates,
    });
  });

  return groups;
};
