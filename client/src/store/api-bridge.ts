/**
 * 识别服务接入桥（specs/api-bridge）。
 * 唯一允许调用外部接口的文件；仅当构建/启动时配置了 VITE_API_BASE 才生效。
 */
import { TYPE_LABELS } from './labels';
import type {
  AlarmLevel,
  EventType,
  SceneKind,
  SecurityEvent,
  SensorState,
} from './types';

const RAW_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

/** 识别服务根地址，空字符串表示不带后端 */
export const API_BASE: string = RAW_BASE.trim().replace(/\/+$/, '');

/** 站点部署根路径，GitHub Pages 下为 /campus-security-prototype/ */
const BASE_PATH: string = import.meta.env.BASE_URL;

/**
 * 静态回放模式：没有配置 VITE_API_BASE 时，直接读仓库内的 demo-api 快照数据，
 * 让线上演示看到的告警、现场图、派单距离与本地接入 8003 时完全一致。
 */
export const REPLAY_MODE: boolean = API_BASE.length === 0;

const FIXTURE_BASE = `${BASE_PATH}demo-api/`;

export const BRIDGE_ENABLED: boolean = API_BASE.length > 0 || REPLAY_MODE;

export const POLL_INTERVAL_MS = 3000;

export type BridgeStatus = 'off' | 'connecting' | 'connected' | 'disconnected';

export type BridgeAction = 'confirm' | 'false_alarm' | 'dispatch' | 'broadcast' | 'clear';

export interface BridgeActionBody {
  action: BridgeAction;
  operatorId: string;
  operatorName: string;
  note?: string;
}

const EVENT_TYPES = Object.keys(TYPE_LABELS) as EventType[];
const LEVELS: AlarmLevel[] = ['L1', 'L2', 'L3'];
const SCENES: SceneKind[] = [
  'corridor',
  'stairs',
  'canteen',
  'lab',
  'gate',
  'guard',
  'perimeter',
  'playground',
  'power',
  'dorm',
];

const SCENE_BY_TYPE: Partial<Record<EventType, SceneKind>> = {
  fire: 'lab',
  smoke: 'corridor',
  crowd: 'stairs',
  fall: 'corridor',
  intrusion: 'gate',
  guard_sleep: 'guard',
  guard_phone: 'guard',
  guard_absent: 'guard',
  health_risk: 'guard',
  vehicle_intrusion: 'gate',
  vehicle_speed: 'gate',
  conflict: 'playground',
};

type Raw = Record<string, unknown>;

const str = (value: unknown, fallback = ''): string =>
  typeof value === 'string' && value.trim() ? value.trim() : fallback;

const num = (value: unknown): number | undefined => {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
};

const pick = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;

/** 相对地址（如 /evidence/x.jpg）拼上识别服务根地址；回放模式拼站点根路径 */
export const resolveMediaUrl = (url?: string): string | undefined => {  if (!url) return undefined;
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  if (!API_BASE) {
    const clean = url.replace(/^\/+/, '');
    return clean.startsWith('demo-api/')
      ? `${BASE_PATH}${clean}`
      : `${FIXTURE_BASE}${clean}`;
  }
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

const toSensors = (raw: unknown, type: EventType): SensorState => {
  const sensors = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  const isFire = type === 'fire';
  return {
    smoke:
      pick(sensors.smoke, ['normal', 'triggered', 'offline'] as const) ??
      (isFire || type === 'smoke' ? 'triggered' : 'normal'),
    temp: pick(sensors.temp, ['normal', 'high', 'offline'] as const) ?? (isFire ? 'high' : 'normal'),
    tempValue: num(sensors.tempValue) ?? (isFire ? 60 : 26),
    manual: pick(sensors.manual, ['idle', 'pressed', 'offline'] as const) ?? 'idle',
  };
};

/**
 * 把识别服务推来的一条事件映射为平台事件。
 * status 一律由平台决定：L1 → observing，其余 → pending。
 * 返回 null 表示该条无法识别（缺 id），调用方跳过，不影响其他事件。
 */
export const toSecurityEvent = (raw: Raw, fallbackCampusId: string): SecurityEvent | null => {
  const id = str(raw.id);
  if (!id) return null;

  const rawType = str(raw.type, 'device');
  const knownType = pick(rawType, EVENT_TYPES);
  const type: EventType = knownType ?? 'device';
  const level: AlarmLevel = pick(raw.level, LEVELS) ?? 'L2';
  const confidenceRaw = num(raw.confidence) ?? 0;
  const confidence = confidenceRaw > 1 ? confidenceRaw / 100 : confidenceRaw;
  const createdAtValue = new Date(str(raw.createdAt, new Date().toISOString()));
  const createdAt = Number.isNaN(createdAtValue.getTime())
    ? new Date().toISOString()
    : createdAtValue.toISOString();
  const reasonBase = str(raw.triggerReason, '识别服务上报');
  const triggerReason = knownType ? reasonBase : `[${rawType}] ${reasonBase}`;
  const evidenceRaw = (raw.evidence && typeof raw.evidence === 'object' ? raw.evidence : {}) as Raw;
  const vlmRaw = (raw.vlm && typeof raw.vlm === 'object' ? raw.vlm : null) as Raw | null;
  const crowdRaw = (raw.crowdContext && typeof raw.crowdContext === 'object'
    ? raw.crowdContext
    : null) as Raw | null;
  const baselineRaw = (crowdRaw?.baseline && typeof crowdRaw.baseline === 'object'
    ? crowdRaw.baseline
    : null) as Raw | null;
  const forecastRaw = (crowdRaw?.forecast && typeof crowdRaw.forecast === 'object'
    ? crowdRaw.forecast
    : null) as Raw | null;

  return {
    id,
    campusId: str(raw.campusId, fallbackCampusId),
    buildingId: str(raw.buildingId, 'unknown'),
    buildingName: str(raw.buildingName, '未知楼栋'),
    areaName: str(raw.areaName, '未知区域'),
    floor: str(raw.floor, '-'),
    type,
    level,
    status: level === 'L1' ? 'observing' : 'pending',
    confidence,
    triggerReason,
    source: str(raw.source, 'camera'),
    cameraId: str(raw.cameraId) || undefined,
    scene: pick(raw.scene, SCENES) ?? SCENE_BY_TYPE[type] ?? 'corridor',
    createdAt,
    updatedAt: createdAt,
    vlm: vlmRaw
      ? {
          conclusion: str(vlmRaw.conclusion, reasonBase),
          confidence: num(vlmRaw.confidence) ?? confidence,
          basis: Array.isArray(vlmRaw.basis) ? vlmRaw.basis.map((item) => String(item)) : [],
        }
      : undefined,
    sensors: toSensors(raw.sensors, type),
    timeline: [],
    assignedPatrolIds: [],
    broadcastText: str(raw.broadcastText),
    broadcastSent: false,
    density: num(raw.density),
    external: true,
    evidence: {
      snapshotUrl: str(evidenceRaw.snapshotUrl) || undefined,
      clipUrl: str(evidenceRaw.clipUrl) || undefined,
    },
    crowdContext: crowdRaw      ? {
          period: str(crowdRaw.period) || undefined,
          localTime: str(crowdRaw.localTime) || undefined,
          limit: num(crowdRaw.limit),
          count: num(crowdRaw.count),
          reason: str(crowdRaw.reason) || undefined,
          baseline: baselineRaw
            ? {
                samples: num(baselineRaw.samples) ?? 0,
                p50: num(baselineRaw.p50),
                p90: num(baselineRaw.p90),
                max: num(baselineRaw.max),
                scope: str(baselineRaw.scope) || undefined,
              }
            : undefined,
          forecast: forecastRaw
            ? { slope: num(forecastRaw.slope), eta_s: num(forecastRaw.eta_s) }
            : undefined,
        }
      : undefined,
    contacts: Array.isArray(raw.contacts)
      ? (raw.contacts as Raw[])
          .map((item) => ({
            number: str(item.number) ?? '',
            service: str(item.service) ?? '',
            simulated: item.simulated === true,
          }))
          .filter((item) => item.number)
      : undefined,
  };
};

/** 识别字段：已存在的事件只更新这些，不动平台的状态、时间线、派单 */
export const mergeRecognition = (
  current: SecurityEvent,
  incoming: SecurityEvent,
): SecurityEvent => ({
  ...current,
  confidence: incoming.confidence,
  triggerReason: incoming.triggerReason,
  sensors: incoming.sensors,
  density: incoming.density,
  crowdContext: incoming.crowdContext ?? current.crowdContext,
  contacts: incoming.contacts ?? current.contacts,
  vlm: incoming.vlm ?? current.vlm,
  evidence: {
    snapshotUrl: incoming.evidence?.snapshotUrl ?? current.evidence?.snapshotUrl,
    clipUrl: incoming.evidence?.clipUrl ?? current.evidence?.clipUrl,
  },
});

/** GET /api/security/events?since=...，兼容直接数组或 { events: [] } */
export const fetchEvents = async (since?: string): Promise<Raw[]> => {
  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const url = REPLAY_MODE
    ? `${FIXTURE_BASE}events.json`
    : `${API_BASE}/api/security/events${query}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body: unknown = await response.json();
  const list = Array.isArray(body)
    ? body
    : body && typeof body === 'object' && Array.isArray((body as Raw).events)
      ? ((body as Raw).events as unknown[])
      : [];
  return list.filter((item): item is Raw => !!item && typeof item === 'object');
};

/** POST /api/security/events/{id}/actions */
export const postAction = async (eventId: string, body: BridgeActionBody): Promise<void> => {
  if (REPLAY_MODE) return;
  const response = await fetch(
    `${API_BASE}/api/security/events/${encodeURIComponent(eventId)}/actions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
};

export interface DispatchGuard {
  guardId: string;
  name: string;
  distanceM: number;
  etaSeconds: number;
  withinSla: boolean;
}

export interface DispatchAssignment {
  eventId: string;
  guardId: string;
  name: string;
  distanceM: number;
  etaSeconds: number;
  level: string;
  assignedAt: string;
  status: string;
}

export interface DispatchResult {
  eventId: string;
  level: string;
  areaName?: string;
  slaSeconds: number;
  ackTimeoutSeconds: number;
  ageSeconds?: number;
  acknowledged: boolean;
  guards: DispatchGuard[];
  best?: DispatchGuard;
  allTooFar: boolean;
  assignment?: DispatchAssignment;
  escalate: boolean;
  reasons: string[];
  reportTo: string[];
}

/** 回放模式下派单快照只需读一次 */
let dispatchFixture: Record<string, DispatchResult> | null = null;

/** GET /api/security/dispatch：最近保安、到场预估与是否已升级 */
export const fetchDispatch = async (eventId: string): Promise<DispatchResult | null> => {
  if (REPLAY_MODE) {
    try {
      if (!dispatchFixture) {
        const response = await fetch(`${FIXTURE_BASE}dispatch.json`);
        if (!response.ok) return null;
        dispatchFixture = (await response.json()) as Record<string, DispatchResult>;
      }
      return dispatchFixture[eventId] ?? null;
    } catch {
      return null;
    }
  }
  if (!BRIDGE_ENABLED) return null;
  try {
    const response = await fetch(
      `${API_BASE}/api/security/dispatch?eventId=${encodeURIComponent(eventId)}`,
    );
    if (!response.ok) return null;
    return (await response.json()) as DispatchResult;
  } catch {
    return null;
  }
};
