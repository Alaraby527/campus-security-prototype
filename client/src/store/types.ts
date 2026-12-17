export type Role = 'patrol' | 'safety' | 'ops';

export type AlarmLevel = 'L1' | 'L2' | 'L3';

export type EventType =
  | 'fire'
  | 'smoke'
  | 'crowd'
  | 'fall'
  | 'intrusion'
  | 'device'
  | 'guard_phone'
  | 'guard_sleep'
  | 'guard_absent'
  | 'health_risk'
  | 'vehicle_intrusion'
  | 'vehicle_speed'
  | 'conflict';

export interface EventEvidence {
  snapshotUrl?: string;
  clipUrl?: string;
}

export type EventStatus =
  | 'pending'
  | 'observing'
  | 'dispatched'
  | 'closed'
  | 'cleared'
  | 'false_alarm';

export type DeviceType = 'camera' | 'smoke' | 'temp' | 'ir' | 'broadcast' | 'manual';

export type DeviceStatus = 'online' | 'offline' | 'occluded';

export type SceneKind =
  | 'corridor'
  | 'stairs'
  | 'canteen'
  | 'lab'
  | 'gate'
  | 'guard'
  | 'perimeter'
  | 'playground'
  | 'power'
  | 'dorm';

export interface TimelineNode {
  id: string;
  time: string;
  date: string;
  title: string;
  actor: string;
  note?: string;
  done: boolean;
}

export interface VlmReview {
  conclusion: string;
  confidence: number;
  basis: string[];
}

export interface SensorState {
  smoke: 'normal' | 'triggered' | 'offline';
  temp: 'normal' | 'high' | 'offline';
  tempValue: number;
  manual: 'idle' | 'pressed' | 'offline';
}

/** 事件联动的外部报警号码（110 / 119 / 120） */
export interface EmergencyContact {
  number: string;
  service: string;
  simulated?: boolean;
}

/** 该点位历史客流基线：按摄像头 + 星期 + 时段统计 */
export interface CrowdBaseline {
  samples: number;
  p50?: number;
  p90?: number;
  max?: number;
  /** weekday：按星期分组；slot：仅按时段；warming：样本不足未启用 */
  scope?: string;
}

/** 短时拥堵预测：按最近采样斜率外推到提醒线 */
export interface CrowdForecast {
  slope?: number;
  eta_s?: number;
}

/** 识别服务返回的人群上下文，用于说明「为什么这个人数算异常」 */
export interface CrowdContext {
  period?: string;
  localTime?: string;
  limit?: number;
  count?: number;
  reason?: string;
  baseline?: CrowdBaseline;
  forecast?: CrowdForecast;
}

export interface SecurityEvent {
  id: string;
  campusId: string;
  buildingId: string;
  buildingName: string;
  areaName: string;
  floor: string;
  type: EventType;
  level: AlarmLevel;
  status: EventStatus;
  confidence: number;
  triggerReason: string;
  source: string;
  cameraId?: string;
  scene: SceneKind;
  createdAt: string;
  updatedAt: string;
  vlm?: VlmReview;
  sensors: SensorState;
  timeline: TimelineNode[];
  assigneeId?: string;
  assignedPatrolIds: string[];
  broadcastText: string;
  broadcastSent: boolean;
  falseAlarmReason?: string;
  reportGenerated?: boolean;
  isDemo?: boolean;
  density?: number;
  escalationNotified?: boolean;
  escalatedAt?: string;
  /** 来自识别服务（api-bridge），处置动作需回传 */
  external?: boolean;
  evidence?: EventEvidence;
  /** 人群点位的历史基线与短时预测，仅识别服务上报的事件带 */
  crowdContext?: CrowdContext;
  /** 需联动的外部号码（110/119/120），simulated 表示演示环境未实际拨打 */
  contacts?: EmergencyContact[];
  simulation?: boolean;
  /** 命中临时静音时记录静音规则 id：事件仍留档，但不弹窗、不自动广播 */
  silencedBy?: string;
}

export interface PatrolTask {
  id: string;
  kind: 'alarm' | 'inspection';
  eventId?: string;
  campusId: string;
  patrolId: string;
  title: string;
  location: string;
  status: 'pending' | 'accepted' | 'arrived' | 'done';
  priority: 'high' | 'normal';
  createdAt: string;
  acceptAt?: string;
  arriveAt?: string;
  doneAt?: string;
  photos: number;
  voiceNote?: string;
  note?: string;
}

export interface SecurityDevice {
  id: string;
  code: string;
  campusId: string;
  buildingId: string;
  areaName: string;
  type: DeviceType;
  name: string;
  status: DeviceStatus;
  lastSeen: string;
  scene?: SceneKind;
  channel?: string;
  workOrder?: {
    id: string;
    status: 'open' | 'processing' | 'done';
    owner: string;
    createdAt: string;
  };
}

export interface PatrolMember {
  id: string;
  name: string;
  campusId: string;
  phone: string;
  online: boolean;
  zone: string;
}

export interface Campus {
  id: string;
  /** 所属学校；区域安全负责人可查看不同学校，学校安全负责人仅可查看本校 */
  schoolId: string;
  schoolName: string;
  name: string;
  shortName: string;
  address: string;
  buildings: { id: string; name: string; floors: number }[];
}

export interface PlanContact {
  name: string;
  role: string;
  phone: string;
}

export interface EmergencyPlan {
  id: string;
  campusId: string;
  buildingId: string;
  buildingName: string;
  type: EventType;
  title: string;
  route: string[];
  assemblyPoints: string[];
  contacts: PlanContact[];
  broadcast: string;
  steps: string[];
  updatedAt: string;
}

export interface DrillRecord {
  id: string;
  campusId: string;
  type: 'fire' | 'evacuation' | 'defense';
  name: string;
  startedAt: string;
  durationSec: number;
  evacuated: number;
  total: number;
  status: 'ongoing' | 'done';
  nodes: { label: string; time: string; done: boolean }[];
}

export interface SafetyReport {
  id: string;
  title: string;
  type: 'weekly' | 'monthly' | 'drill' | 'event';
  campusId?: string;
  period: string;
  createdAt: string;
  summary: string;
  highlights: string[];
}

export interface AppUser {
  id: string;
  username: string;
  password: string;
  name: string;
  role: Role;
  roleLabel: string;
  title: string;
  campusId: string;
  patrolMemberId?: string;
}

export interface ThresholdConfig {
  l1Max: number;
  l2Max: number;
  densityWarn: number;
  densityCritical: number;
  escalateSeconds: number;
  notifyRoles: Role[];
  escalateTo: Role;
}

export interface RolePerms {
  /** 学校安全负责人可执行确认 / 派单 / 消警 / 误报 / 生成报告等处置操作 */
  safetyOperate: boolean;
  /** 学校安全负责人可将事件升级督办给区域安全负责人 */
  safetyEscalate: boolean;
  /** 区域安全负责人可切换查看全部校区 */
  opsCrossCampus: boolean;
}

export type GuardReminderType = 'guard_sleep' | 'guard_phone' | 'guard_absent';

export type GuardReminderStatus =
  | 'reminded'
  | 'appealed'
  | 'appeal_accepted'
  | 'answered'
  | 'escalated_l1'
  | 'escalated_l2'
  | 'closed';

export interface GuardReminder {
  id: string;
  campusId: string;
  buildingId: string;
  buildingName: string;
  areaName: string;
  guardName: string;
  type: GuardReminderType;
  status: GuardReminderStatus;
  createdAt: string;
  remindSentAt: string;
  appealDeadline?: string;
  appealReason?: string;
  appealNote?: string;
  escalatedAt?: string;
  level2At?: string;
  closedAt?: string;
  timeline: TimelineNode[];
}

export interface DutyShift {
  id: string;
  campusId: string;
  post: string;
  buildingName: string;
  areaName: string;
  guardName: string;
  shift: string;
  phone: string;
  status: 'online' | 'offline';
}

export interface PatrolPoint {
  id: string;
  time: string;
  label: string;
  status: 'done' | 'pending' | 'missed';
}

export interface PatrolTrack {
  id: string;
  campusId: string;
  patrolName: string;
  zone: string;
  status: 'on_patrol' | 'done';
  lastSeen: string;
  points: PatrolPoint[];
}

/** 临时静音规则：按校区 / 楼栋 / 区域 / 事件类型圈定范围，到期自动失效 */
export interface AlertSilence {
  id: string;
  campusId: string;
  buildingId?: string;
  buildingName?: string;
  areaName?: string;
  type?: EventType;
  reason: string;
  createdAt: string;
  expiresAt: string;
  createdBy: string;
}

export type ReviewLabel = 'true_alarm' | 'false_alarm';

export type ReviewSampleStatus = 'pending' | 'in_dataset' | 'excluded';

/** 复核样本：把确认过的真实告警与误报沉淀为评测集素材（演示仅存本地） */
export interface ReviewSample {
  id: string;
  eventId: string;
  campusId: string;
  buildingName: string;
  areaName: string;
  type: EventType;
  level: AlarmLevel;
  label: ReviewLabel;
  reason?: string;
  source: 'auto_false_alarm' | 'auto_closed' | 'manual';
  status: ReviewSampleStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppState {
  currentUserId: string | null;
  activeCampusId: string;
  perms: RolePerms;
  events: SecurityEvent[];
  tasks: PatrolTask[];
  devices: SecurityDevice[];
  plans: EmergencyPlan[];
  drills: DrillRecord[];
  reports: SafetyReport[];
  guardReminders: GuardReminder[];
  dutyShifts: DutyShift[];
  patrolTracks: PatrolTrack[];
  thresholds: ThresholdConfig;
  sequence: number;
  seedDate: string;
  falseAlarmTags: string[];
  silences: AlertSilence[];
  reviewSamples: ReviewSample[];
}

export interface DashboardMetrics {
  todayCount: number;
  pendingCount: number;
  pendingConfirmCount: number;
  closedCount: number;
  onlineDeviceCount: number;
  totalDeviceCount: number;
  avgFirstActionMinutes: number | null;
  l3Today: number;
}
