import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'sonner';

import {
  BRIDGE_ENABLED,
  POLL_INTERVAL_MS,
  fetchEvents,
  mergeRecognition,
  postAction,
  toSecurityEvent,
  type BridgeAction,
  type BridgeStatus,
} from './api-bridge';

import {
  campuses,
  patrolMembers,
  seedEventId,
  seedState,
  users,
} from './demo-data';
import { matchingSilence } from './alert-noise';
import { ROLE_LABELS, STORAGE_KEY, TYPE_LABELS } from './labels';
import type {
  AlertSilence,
  AppState,
  AppUser,
  Campus,
  DashboardMetrics,
  EventStatus,
  EventType,
  GuardReminder,
  GuardReminderType,
  PatrolTask,
  ReviewLabel,
  ReviewSample,
  ReviewSampleStatus,
  RolePerms,
  SecurityEvent,
  ThresholdConfig,
  TimelineNode,
} from './types';

const pad = (n: number) => String(n).padStart(2, '0');

const nowClock = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const todayLabel = () => {
  const d = new Date();
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const makeNode = (title: string, actor: string, note?: string): TimelineNode => ({
  id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  time: nowClock(),
  date: todayLabel(),
  title,
  actor,
  note,
  done: true,
});

/** 从已处置事件生成一条复核样本（演示版仅存浏览器本地） */
const buildReviewSample = (
  event: SecurityEvent,
  label: ReviewLabel,
  source: ReviewSample['source'],
  nextIndex: number,
  nowIso: string,
  reason?: string,
): ReviewSample => ({
  id: `RS-${String(nextIndex).padStart(4, '0')}`,
  eventId: event.id,
  campusId: event.campusId,
  buildingName: event.buildingName,
  areaName: event.areaName,
  type: event.type,
  level: event.level,
  label,
  reason: reason ?? event.falseAlarmReason,
  source,
  status: 'pending',
  createdAt: nowIso,
  updatedAt: nowIso,
});

const parseSeedDate = (value: string): number => {
  if (!/^\d{8}$/.test(value)) return Date.now();
  return new Date(
    Number(value.slice(0, 4)),
    Number(value.slice(4, 6)) - 1,
    Number(value.slice(6, 8)),
  ).getTime();
};

const shiftIso = (value: string, days: number): string => {
  const time = new Date(value).getTime();
  return new Date(time + days * 86400000).toISOString();
};

const reanchorDemo = (state: AppState): AppState => {
  const today = new Date();
  const todayKey = `${today.getFullYear()}${pad(today.getMonth() + 1)}${pad(today.getDate())}`;
  if (state.seedDate === todayKey) return state;

  const start = parseSeedDate(state.seedDate);
  const current = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const days = Math.round((current - start) / 86400000);
  if (!Number.isFinite(days) || days === 0) {
    return { ...state, seedDate: todayKey };
  }

  return {
    ...state,
    seedDate: todayKey,
    events: state.events.map((event) => ({
      ...event,
      createdAt: shiftIso(event.createdAt, days),
      updatedAt: shiftIso(event.updatedAt, days),
    })),
    tasks: state.tasks.map((task) => ({
      ...task,
      createdAt: shiftIso(task.createdAt, days),
      acceptAt: task.acceptAt ? shiftIso(task.acceptAt, days) : undefined,
      arriveAt: task.arriveAt ? shiftIso(task.arriveAt, days) : undefined,
      doneAt: task.doneAt ? shiftIso(task.doneAt, days) : undefined,
    })),
    drills: state.drills.map((drill) => ({
      ...drill,
      startedAt: shiftIso(drill.startedAt, days),
    })),
    reports: state.reports.map((report) => ({
      ...report,
      createdAt: shiftIso(report.createdAt, days),
    })),
  };
};

const loadState = (): AppState => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      // 旧版本演示数据缺少四类新增场景（在岗/车辆/冲突），自动重置一次
      const hasV1Coverage =
        Array.isArray(parsed?.events) &&
        parsed.events.some(
          (event) =>
            event.type === 'vehicle_intrusion' || event.type === 'conflict',
        ) &&
        Array.isArray(parsed?.devices) &&
        parsed.devices.some(
          (device) => device.id === 'd38' && device.scene === 'perimeter',
        ) &&
        Array.isArray(parsed?.guardReminders) &&
        parsed.guardReminders.length > 0 &&
        Array.isArray(parsed?.dutyShifts) &&
        Array.isArray(parsed?.patrolTracks);
      if (parsed && hasV1Coverage && parsed.thresholds) {
        // 旧存档补上角色权限默认值
        const validRoles = ['patrol', 'safety', 'ops'];
        const notifyRoles = (parsed.thresholds.notifyRoles ?? []).filter(
          (role) => validRoles.includes(role),
        );
        const escalateTo = validRoles.includes(parsed.thresholds.escalateTo)
          ? parsed.thresholds.escalateTo
          : 'ops';
        const withPerms: AppState = {
          ...parsed,
          currentUserId:
            parsed.currentUserId === 'u_duty' ? null : parsed.currentUserId,
          perms: {
            safetyOperate: true,
            safetyEscalate: parsed.perms?.safetyEscalate ?? true,
            opsCrossCampus: parsed.perms?.opsCrossCampus ?? true,
          },
          thresholds: {
            ...parsed.thresholds,
            notifyRoles: notifyRoles.length ? notifyRoles : ['safety', 'ops'],
            escalateTo,
          },
          silences: Array.isArray(parsed.silences) ? parsed.silences : [],
          reviewSamples: Array.isArray(parsed.reviewSamples)
            ? parsed.reviewSamples
            : [],
        };
        return reanchorDemo(withPerms);
      }
    }
  } catch {
    // ignore broken storage
  }
  return seedState();
};

const isToday = (value: string): boolean => {
  const date = new Date(value);
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
};

const ACTIVE_STATUSES: EventStatus[] = ['pending', 'observing', 'dispatched'];

interface SimulationSpec {
  type: EventType;
  campusId: string;
  buildingId: string;
  buildingName: string;
  areaName: string;
  floor: string;
  level: 'L1' | 'L2' | 'L3';
  confidence: number;
  triggerReason: string;
  source: string;
  cameraId: string;
  scene: SecurityEvent['scene'];
  vlm: { conclusion: string; confidence: number; basis: string[] };
  broadcast: string;
  density?: number;
}

const SIMULATIONS: SimulationSpec[] = [
  {
    type: 'smoke',
    campusId: 'c_east',
    buildingId: 'b_dorm_a',
    buildingName: '宿舍楼 A 栋',
    areaName: '四层走廊',
    floor: '4F',
    level: 'L2',
    confidence: 0.79,
    triggerReason: '烟雾识别连续 4 帧命中，浓度上升',
    source: '摄像头 CAM-DA-04-01',
    cameraId: 'CAM-DA-04-01',
    scene: 'corridor',
    vlm: {
      conclusion: '疑似真实烟雾，置信度 0.84，建议现场核查',
      confidence: 0.84,
      basis: ['烟雾边缘扩散自然', '同层烟感尚未触发', '无用水与施工记录'],
    },
    broadcast: '宿舍楼 A 栋四层走廊检测到烟雾，请就近人员核查，保持通道畅通，暂勿使用电梯。',
  },
  {
    type: 'fire',
    campusId: 'c_east',
    buildingId: 'b_canteen',
    buildingName: '食堂',
    areaName: '二层燃气间',
    floor: '2F',
    level: 'L3',
    confidence: 0.92,
    triggerReason: '明火识别 + 温感 68℃，触发 L3 自动处置',
    source: '摄像头 CAM-CT-02-02 / 温感 T-CT-0201',
    cameraId: 'CAM-CT-02-02',
    scene: 'canteen',
    vlm: {
      conclusion: '确认为真实明火，需立即疏散并关闭燃气',
      confidence: 0.92,
      basis: ['明火面积持续扩大', '温感 68℃ 超阈值', '燃气浓度传感器小幅上升'],
    },
    broadcast: '食堂二层燃气间发生火情，请就餐人员立即从东侧出口撤离至食堂前广场，不要奔跑推挤。',
  },
  {
    type: 'crowd',
    campusId: 'c_east',
    buildingId: 'b_teach_b',
    buildingName: '教学楼 B 栋',
    areaName: '一层主楼梯口',
    floor: '1F',
    level: 'L2',
    confidence: 0.82,
    triggerReason: '人群密度 6.4 人/㎡，持续 90 秒',
    source: '摄像头 CAM-TB-01-01',
    cameraId: 'CAM-TB-01-01',
    scene: 'stairs',
    vlm: {
      conclusion: '楼梯口出现聚集，存在踩踏风险，建议立即分流',
      confidence: 0.82,
      basis: ['密度 6.4 人/㎡', '下行速度低于 0.3m/s', '与放学时段重合'],
    },
    broadcast: '教学楼 B 栋一层楼梯口人流密集，请各班停止下楼，改走西侧楼梯，保持队形。',
    density: 6.4,
  },
  {
    type: 'crowd',
    campusId: 'c_west',
    buildingId: 'b_gate_w',
    buildingName: '校门',
    areaName: '访客通道',
    floor: '1F',
    level: 'L1',
    confidence: 0.46,
    triggerReason: '放学前访客通道密度 4.1 人/㎡',
    source: '摄像头 CAM-GW-01-01',
    cameraId: 'CAM-GW-01-01',
    scene: 'gate',
    vlm: {
      conclusion: '轻度聚集，建议持续观察',
      confidence: 0.52,
      basis: ['密度低于预警阈值', '流动正常'],
    },
    broadcast: '',
    density: 4.1,
  },
  {
    type: 'guard_sleep',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '门卫室值班岗',
    floor: '1F',
    level: 'L2',
    confidence: 0.82,
    triggerReason: '值守姿态识别持续 12 分钟低头伏案、无动作，疑似睡岗',
    source: '摄像头 CAM-GT-02-01',
    cameraId: 'CAM-GT-02-01',
    scene: 'guard',
    vlm: {
      conclusion: '疑似睡岗，建议立即广播点名或通知附近保安到场核实',
      confidence: 0.84,
      basis: ['姿态连续 12 分钟无明显变化', '头肩前倾、面部朝下', '夜间值守时段无访客记录'],
    },
    broadcast: '门卫室值班岗请立即应答，监控中心进行在岗抽查。',
  },
  {
    type: 'guard_phone',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '门卫室值班岗',
    floor: '1F',
    level: 'L2',
    confidence: 0.78,
    triggerReason: '值守期间长时间低头看手机 6 分钟，期间 3 次未抬头巡视',
    source: '摄像头 CAM-GT-02-01',
    cameraId: 'CAM-GT-02-01',
    scene: 'guard',
    vlm: {
      conclusion: '疑似值守玩手机，建议广播提醒并记录',
      confidence: 0.8,
      basis: ['手持设备屏幕朝向面部', '连续 6 分钟未抬头', '同期无访客进出'],
    },
    broadcast: '门卫室值班岗请收起手机，保持值守状态。',
  },
  {
    type: 'guard_absent',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '门卫室值班岗',
    floor: '1F',
    level: 'L2',
    confidence: 0.85,
    triggerReason: '值班岗连续 8 分钟画面中无人，未登记离岗',
    source: '摄像头 CAM-GT-02-01',
    cameraId: 'CAM-GT-02-01',
    scene: 'guard',
    vlm: {
      conclusion: '值班岗位无人，疑似脱岗，建议立即联系当班保安并就近派人核查',
      confidence: 0.86,
      basis: ['连续 8 分钟画面内无人员出现', '无离岗登记与报备记录', '门卫室电话无人接听'],
    },
    broadcast: '门卫室值班岗请立即回到岗位并应答，监控中心进行在岗核查。',
  },
  {
    type: 'health_risk',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '门卫室值班岗',
    floor: '1F',
    level: 'L3',
    confidence: 0.94,
    triggerReason: '值班人员突然倒地，10 秒未起身；智能手环心率 168 次/分',
    source: '摄像头 CAM-GT-02-01 / 健康手环',
    cameraId: 'CAM-GT-02-01',
    scene: 'guard',
    vlm: {
      conclusion: '值班人员倒地无起身动作，疑似晕厥，需立即现场排查并呼叫急救',
      confidence: 0.94,
      basis: ['倒地后 10 秒无肢体动作', '手环心率 168 次/分且持续偏高', '值班室同期无访客'],
    },
    broadcast: '门卫室值班岗有人倒地，请就近保安立即前往查看并携带急救箱，同步呼叫校医。',
  },
  {
    type: 'vehicle_speed',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '校门外主路',
    floor: '室外',
    level: 'L2',
    confidence: 0.9,
    triggerReason: '车辆通过校门口限速区，车速 42 km/h（限速 20 km/h）',
    source: '卡口相机 CAM-KK-01',
    cameraId: 'CAM-KK-01',
    scene: 'gate',
    vlm: {
      conclusion: '车辆明显超速通过校门口，建议通知门岗提醒减速',
      confidence: 0.88,
      basis: ['连续 3 帧车速测算 42 km/h', '路段限速标识 20 km/h', '非上下学高峰时段，学生较少'],
    },
    broadcast: '校门口有车辆超速通过，请门岗注意避让并提醒司机减速。',
  },
  {
    type: 'vehicle_intrusion',
    campusId: 'c_east',
    buildingId: 'b_gate',
    buildingName: '校门',
    areaName: '人车混行通道',
    floor: '1F',
    level: 'L3',
    confidence: 0.93,
    triggerReason: '未登记车辆强行跟车闯入校门，车牌被遮挡',
    source: '卡口相机 CAM-KK-01 / 道闸联动',
    cameraId: 'CAM-KK-01',
    scene: 'gate',
    vlm: {
      conclusion: '黑色轿车跟车尾随闯入，建议立即拦截并上报',
      confidence: 0.93,
      basis: ['车牌区域被遮挡', '跟车距离不足 2 米通过道闸', '车辆未录入白名单'],
    },
    broadcast: '校门发现未授权车辆闯入，门岗请立即关闭道闸拦截，巡逻保安前往支援，注意避让。',
  },
  {
    type: 'conflict',
    campusId: 'c_east',
    buildingId: 'b_canteen',
    buildingName: '食堂',
    areaName: '一层打餐区',
    floor: '1F',
    level: 'L2',
    confidence: 0.79,
    triggerReason: '两人发生推搡与肢体冲突，持续 8 秒，周边人员围观',
    source: '摄像头 CAM-CT-01-01',
    cameraId: 'CAM-CT-01-01',
    scene: 'canteen',
    vlm: {
      conclusion: '两人发生推搡冲突，建议立即广播劝离并派保安到场',
      confidence: 0.81,
      basis: ['双臂推搡动作连续 8 秒', '周边 5 人驻足围观', '未见持械'],
    },
    broadcast: '食堂一层打餐区有人发生争执，请附近老师和保安立即上前劝离，不要围观。',
  },
  {
    type: 'smoke',
    campusId: 'c_east',
    buildingId: 'b_periph',
    buildingName: '校园外围',
    areaName: '东北角垃圾站',
    floor: '室外',
    level: 'L2',
    confidence: 0.86,
    triggerReason: '红外测温 68℃ 超阈值 + 烟雾识别命中，垃圾站出现阴燃',
    source: '摄像头 CAM-PH-01 / 红外测温 IR-PH-01',
    cameraId: 'CAM-PH-01',
    scene: 'playground',
    vlm: {
      conclusion: '垃圾站杂物阴燃，火势较小，需现场扑灭并清理',
      confidence: 0.87,
      basis: ['烟雾自垃圾堆底部升起', '红外测温 68℃ 高于环境温度', '围墙外无其他热源'],
    },
    broadcast: '校园东北角围墙外垃圾站检测到冒烟，请后勤与保安到场查看，不要靠近堆放杂物。',
  },
];

export interface AppStore {
  state: AppState;
  campuses: Campus[];
  users: AppUser[];
  currentUser: AppUser | null;
  activeCampus: Campus | null;
  visibleEvents: SecurityEvent[];
  metrics: DashboardMetrics;
  patrolMembers: typeof patrolMembers;
  login: (username: string, password: string) => boolean;
  logout: () => void;
  switchUser: (userId: string) => void;
  setActiveCampus: (campusId: string) => void;
  confirmEvent: (eventId: string) => void;
  broadcastEvent: (eventId: string) => void;
  dispatchEvent: (eventId: string, patrolId: string) => void;
  transferToField: (eventId: string, patrolId?: string) => void;
  markFalseAlarm: (eventId: string, reason: string) => void;
  clearEvent: (eventId: string) => void;
  generateEventReport: (eventId: string) => void;
  acceptTask: (taskId: string) => void;
  arriveTask: (taskId: string) => void;
  completeTask: (taskId: string, note?: string) => void;
  addTaskPhoto: (taskId: string) => void;
  setVoiceNote: (taskId: string, text: string) => void;
  triggerSimulation: (type?: EventType, buildingId?: string) => SecurityEvent;
  triggerGuardReminder: (
    type: GuardReminderType,
    buildingId?: string,
  ) => GuardReminder;
  guardRespond: (reminderId: string) => void;
  guardAppeal: (reminderId: string, reason: string, note?: string) => void;
  reviewGuardAppeal: (reminderId: string, accept: boolean) => void;
  escalateGuardReminder: (reminderId: string) => void;
  startDrill: (campusId: string, type: 'fire' | 'evacuation' | 'defense') => string;
  finishDrill: (drillId: string) => void;
  createReport: (type: 'weekly' | 'monthly' | 'drill') => string;
  updateThresholds: (patch: Partial<ThresholdConfig>) => void;
  createWorkOrder: (deviceId: string) => void;
  resolveWorkOrder: (deviceId: string) => void;
  createInspectionTask: (input: {
    campusId: string;
    patrolId: string;
    title: string;
    location: string;
  }) => string;
  escalateEvent: (eventId: string, manual?: boolean) => void;
  updatePerms: (patch: Partial<RolePerms>) => void;
  /** 临时静音：同范围内新告警仍留档，但不弹窗、不自动广播；到期自动恢复 */
  createSilence: (input: {
    campusId: string;
    buildingId?: string;
    buildingName?: string;
    areaName?: string;
    type?: EventType;
    durationMinutes: number;
    reason: string;
  }) => AlertSilence | undefined;
  endSilence: (id: string) => void;
  /** 当前覆盖某条事件的生效静音规则 */
  findSilenceForEvent: (event: SecurityEvent) => AlertSilence | undefined;
  /** 手动把事件加入复核样本库；已存在则返回原样本 */
  addReviewSample: (eventId: string) => ReviewSample | undefined;
  setReviewSampleStatus: (id: string, status: ReviewSampleStatus) => void;
  resetDemo: () => void;
  eventById: (eventId: string) => SecurityEvent | undefined;
  /** 识别服务连接状态；未配置 VITE_API_BASE 时为 'off' */
  bridgeStatus: BridgeStatus;
}

const StoreContext = createContext<AppStore | null>(null);

export const AppStoreProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<AppState>(loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // storage may be unavailable
    }
  }, [state]);

  const currentUser = useMemo(
    () => users.find((user) => user.id === state.currentUserId) ?? null,
    [state.currentUserId],
  );

  // ---- 识别服务接入桥（specs/api-bridge）----
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>(
    BRIDGE_ENABLED ? 'connecting' : 'off',
  );
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const userRef = useRef<AppUser | null>(currentUser);
  userRef.current = currentUser;

  /** 处置动作回传：仅对来自识别服务的事件生效，失败只提示不回滚 */
  const reportAction = useCallback(
    (eventId: string | undefined, action: BridgeAction, note?: string) => {
      if (!BRIDGE_ENABLED || !eventId) return;
      const event = stateRef.current.events.find((item) => item.id === eventId);
      if (!event?.external) return;
      const user = userRef.current;
      postAction(eventId, {
        action,
        operatorId: user?.username ?? 'unknown',
        operatorName: user?.name ?? '学校安全负责人',
        note,
      }).catch(() => {
        toast.warning('处置结果未能回传识别服务', {
          description: `${eventId} · ${action}，本地处置已生效`,
        });
      });
    },
    [],
  );

  useEffect(() => {
    if (!BRIDGE_ENABLED) return undefined;
    let cancelled = false;
    let since: string | undefined;
    const knownCampus = new Set(campuses.map((campus) => campus.id));
    const fallbackCampus = campuses[0]?.id ?? 'c_east';

    const poll = async (): Promise<void> => {
      try {
        const rawList = await fetchEvents(since);
        if (cancelled) return;
        setBridgeStatus('connected');
        const incoming = rawList
          .map((raw) => toSecurityEvent(raw, fallbackCampus))
          .filter((event): event is SecurityEvent => event !== null)
          .map((event) =>
            knownCampus.has(event.campusId) ? event : { ...event, campusId: fallbackCampus },
          );
        if (incoming.length === 0) return;
        incoming.forEach((event) => {
          if (!since || event.createdAt > since) since = event.createdAt;
        });
        setState((prev) => {
          const byId = new Map(prev.events.map((event) => [event.id, event]));
          const fresh: SecurityEvent[] = [];
          incoming.forEach((event) => {
            const current = byId.get(event.id);
            if (current) {
              byId.set(event.id, mergeRecognition(current, event));
            } else if (!fresh.some((item) => item.id === event.id)) {
              const silence = matchingSilence(prev.silences, event);
              fresh.push({
                ...event,
                assignedPatrolIds: patrolMembers
                  .filter((member) => member.campusId === event.campusId && member.online)
                  .slice(0, 2)
                  .map((member) => member.id),
                silencedBy: silence?.id,
                broadcastSent: silence ? false : event.broadcastSent,
                timeline: [
                  makeNode('触发识别', '识别服务', event.triggerReason),
                  ...(silence
                    ? [
                        makeNode(
                          '临时静音',
                          '静音规则',
                          `命中「${silence.reason}」，本次只留档：不弹窗、不自动广播`,
                        ),
                      ]
                    : []),
                  makeNode('待人工确认', '系统', '等待学校安全负责人确认'),
                ],
              });
            }
          });
          return {
            ...prev,
            events: [
              ...fresh.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
              ...prev.events.map((event) => byId.get(event.id) ?? event),
            ],
          };
        });
      } catch {
        if (!cancelled) setBridgeStatus('disconnected');
      }
    };

    void poll();
    const timer = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  const activeCampus = useMemo(
    () => campuses.find((campus) => campus.id === state.activeCampusId) ?? null,
    [state.activeCampusId],
  );

  const visibleEvents = useMemo(() => {
    const list =
      state.activeCampusId === 'all'
        ? state.events
        : state.events.filter((event) => event.campusId === state.activeCampusId);
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [state.events, state.activeCampusId]);

  const metrics = useMemo<DashboardMetrics>(() => {
    const scoped =
      state.activeCampusId === 'all'
        ? state.events
        : state.events.filter((event) => event.campusId === state.activeCampusId);
    const devices =
      state.activeCampusId === 'all'
        ? state.devices
        : state.devices.filter((device) => device.campusId === state.activeCampusId);
    const today = scoped.filter((event) => isToday(event.createdAt));
    const todayValid = today.filter((event) => event.status !== 'false_alarm');
    const resolved = scoped.filter(
      (event) => event.status === 'closed' || event.status === 'cleared',
    );
    const responseMinutes = resolved
      .map((event) => {
        const firstAction = event.timeline.find(
          (node) =>
            node.title.includes('确认') ||
            node.title.includes('派单') ||
            node.title.includes('到场') ||
            node.title.includes('自动'),
        );
        if (!firstAction) return null;
        const start = new Date(event.createdAt).getTime();
        const [h, m, s] = firstAction.time.split(':').map(Number);
        const base = new Date(event.createdAt);
        const actionTime = new Date(
          base.getFullYear(),
          base.getMonth(),
          base.getDate(),
          h,
          m,
          s,
        ).getTime();
        const diff = (actionTime - start) / 60000;
        return diff > 0 && diff < 30 ? diff : null;
      })
      .filter((value): value is number => value !== null);
    const avg =
      responseMinutes.length > 0
        ? responseMinutes.reduce((sum, value) => sum + value, 0) / responseMinutes.length
        : null;

    return {
      todayCount: todayValid.length,
      pendingCount: scoped.filter((event) =>
        ACTIVE_STATUSES.includes(event.status),
      ).length,
      pendingConfirmCount: scoped.filter(
        (event) => event.status === 'pending' || event.status === 'observing',
      ).length,
      closedCount: today.filter(
        (event) => event.status === 'closed' || event.status === 'cleared',
      ).length,
      onlineDeviceCount: devices.filter((device) => device.status === 'online').length,
      totalDeviceCount: devices.length,
      avgFirstActionMinutes: avg === null ? null : Number(avg.toFixed(1)),
      l3Today: todayValid.filter((event) => event.level === 'L3').length,
    };
  }, [state.events, state.devices, state.activeCampusId]);

  const patchEvent = useCallback(
    (eventId: string, updater: (event: SecurityEvent) => SecurityEvent) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((event) =>
          event.id === eventId ? updater(event) : event,
        ),
      }));
    },
    [],
  );

  const login = useCallback((username: string, password: string) => {
    const user = users.find(
      (item) => item.username === username.trim() && item.password === password,
    );
    if (!user) return false;
    setState((prev) => ({
      ...prev,
      currentUserId: user.id,
      activeCampusId: user.campusId,
    }));
    return true;
  }, []);

  const logout = useCallback(() => {
    setState((prev) => ({ ...prev, currentUserId: null }));
  }, []);

  const switchUser = useCallback((userId: string) => {
    const user = users.find((item) => item.id === userId);
    if (!user) return;
    setState((prev) => ({
      ...prev,
      currentUserId: user.id,
      activeCampusId: user.campusId,
    }));
  }, []);

  const setActiveCampus = useCallback((campusId: string) => {
    setState((prev) => {
      const user = users.find((item) => item.id === prev.currentUserId);
      if (!user) return { ...prev, activeCampusId: campusId };
      const canCross = user.role === 'ops' && prev.perms.opsCrossCampus;
      // 无跨校区权限的角色只允许看本校
      return {
        ...prev,
        activeCampusId: canCross ? campusId : user.campusId,
      };
    });
  }, []);

  const updatePerms = useCallback((patch: Partial<RolePerms>) => {
    setState((prev) => ({
      ...prev,
      perms: { ...prev.perms, ...patch },
    }));
  }, []);

  const confirmEvent = useCallback(
    (eventId: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'confirm');
      patchEvent(eventId, (event) => ({
        ...event,
        status: 'dispatched',
        updatedAt: new Date().toISOString(),
        timeline: [
          ...event.timeline,
          makeNode('人工确认', operator, '确认为真实事件，进入处置流程'),
        ],
      }));
    },
    [currentUser, patchEvent],
  );

  const broadcastEvent = useCallback(
    (eventId: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'broadcast');
      patchEvent(eventId, (event) => event.broadcastSent ? event : ({
        ...event,
        broadcastSent: true,
        updatedAt: new Date().toISOString(),
        timeline: [
          ...event.timeline,
          makeNode('广播播报', operator, `已播报：${event.broadcastText || '预置广播词'}`),
        ],
      }));
    },
    [currentUser, patchEvent],
  );

  const dispatchEvent = useCallback(
    (eventId: string, patrolId: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'dispatch', `派单至 ${patrolMembers.find((m) => m.id === patrolId)?.name ?? patrolId}`);
      setState((prev) => {
        const event = prev.events.find((item) => item.id === eventId);
        if (!event) return prev;
        const member = patrolMembers.find((item) => item.id === patrolId);
        const exists = prev.tasks.some(
          (task) => task.eventId === eventId && task.patrolId === patrolId,
        );
        const task: PatrolTask = {
          id: `TK-${1050 + prev.tasks.length}`,
          kind: 'alarm',
          eventId,
          campusId: event.campusId,
          patrolId,
          title: `${event.buildingName}${event.areaName}现场处置`,
          location: `${event.buildingName} ${event.floor} ${event.areaName}`,
          status: 'pending',
          priority: event.level === 'L3' ? 'high' : 'normal',
          createdAt: new Date().toISOString(),
          photos: 0,
        };
        if (exists) return prev;
        return {
          ...prev,
          tasks: [task, ...prev.tasks],
          events: prev.events.map((item) =>
            item.id === eventId
              ? {
                  ...item,
                  status: 'dispatched',
                  assigneeId: patrolId,
                  assignedPatrolIds: Array.from(
                    new Set([...item.assignedPatrolIds, patrolId]),
                  ),
                  updatedAt: new Date().toISOString(),
                  timeline: [
                    ...item.timeline,
                    makeNode(
                      '派单',
                      operator,
                      `已派发至 ${member?.name ?? patrolId}，等待处理`,
                    ),
                  ],
                }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  const transferToField = useCallback(
    (eventId: string, chosenPatrolId?: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'dispatch', '转现场核查');
      setState((prev) => {
        const event = prev.events.find((item) => item.id === eventId);
        if (!event) return prev;
        const candidates = event.assignedPatrolIds.length
          ? event.assignedPatrolIds
          : patrolMembers
              .filter((member) => member.campusId === event.campusId && member.online)
              .map((member) => member.id);
        const patrolId = chosenPatrolId ?? candidates[0] ?? patrolMembers[0].id;
        const member = patrolMembers.find((item) => item.id === patrolId);
        const exists = prev.tasks.some(
          (task) => task.eventId === eventId && task.patrolId === patrolId,
        );
        const task: PatrolTask = {
          id: `TK-${1050 + prev.tasks.length}`,
          kind: 'alarm',
          eventId,
          campusId: event.campusId,
          patrolId,
          title: `${event.buildingName}${event.areaName}转现场核查`,
          location: `${event.buildingName} ${event.floor} ${event.areaName}`,
          status: 'pending',
          priority: 'high',
          createdAt: new Date().toISOString(),
          photos: 0,
        };
        if (exists) return prev;
        return {
          ...prev,
          tasks: [task, ...prev.tasks],
          events: prev.events.map((item) =>
            item.id === eventId
              ? {
                  ...item,
                  status: 'dispatched',
                  assigneeId: patrolId,
                  assignedPatrolIds: Array.from(
                    new Set([...item.assignedPatrolIds, patrolId]),
                  ),
                  updatedAt: new Date().toISOString(),
                  timeline: [
                    ...item.timeline,
                    makeNode(
                      '转现场',
                      operator,
                      `已转现场核查，指派 ${member?.name ?? patrolId}`,
                    ),
                  ],
                }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  const markFalseAlarm = useCallback(
    (eventId: string, reason: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'false_alarm', reason);
      setState((prev) => {
        const event = prev.events.find((item) => item.id === eventId);
        if (!event) return prev;
        const nowIso = new Date().toISOString();
        const hasSample = prev.reviewSamples.some(
          (sample) => sample.eventId === eventId,
        );
        const sample = hasSample
          ? null
          : buildReviewSample(
              event,
              'false_alarm',
              'auto_false_alarm',
              prev.reviewSamples.length + 1,
              nowIso,
              reason,
            );
        return {
          ...prev,
          events: prev.events.map((item) =>
            item.id === eventId
              ? {
                  ...item,
                  status: 'false_alarm',
                  falseAlarmReason: reason,
                  updatedAt: nowIso,
                  timeline: [
                    ...item.timeline,
                    makeNode('标记误报', operator, `误报原因：${reason}`),
                  ],
                }
              : item,
          ),
          reviewSamples: sample
            ? [sample, ...prev.reviewSamples]
            : prev.reviewSamples,
        };
      });
    },
    [currentUser],
  );

  const clearEvent = useCallback(
    (eventId: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      reportAction(eventId, 'clear');
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) =>
          task.eventId === eventId && task.status !== 'done'
            ? { ...task, status: 'done', doneAt: new Date().toISOString() }
            : task,
        ),
        events: prev.events.map((event) =>
          event.id === eventId
            ? {
                ...event,
                status: 'cleared',
                updatedAt: new Date().toISOString(),
                timeline: [
                  ...event.timeline,
                  makeNode('消警', operator, '现场处置完成，告警解除'),
                ],
              }
            : event,
        ),
      }));
    },
    [currentUser],
  );

  const generateEventReport = useCallback(
    (eventId: string) => {
      const operator = currentUser?.name ?? '学校安全负责人';
      setState((prev) => {
        const event = prev.events.find((item) => item.id === eventId);
        if (!event || event.status !== 'cleared') return prev;
        const nowIso = new Date().toISOString();
        const hasSample = prev.reviewSamples.some(
          (sample) => sample.eventId === eventId,
        );
        const sample = hasSample
          ? null
          : buildReviewSample(
              event,
              'true_alarm',
              'auto_closed',
              prev.reviewSamples.length + 1,
              nowIso,
            );
        const report = {
          id: `RP-${Date.now().toString().slice(-6)}`,
          title: `${event.buildingName}${event.areaName}事件报告`,
          type: 'event' as const,
          campusId: event.campusId,
          period: `${event.timeline[0]?.date ?? todayLabel()} ${event.timeline[0]?.time ?? ''}`,
          createdAt: nowIso,
          summary: `${event.id}：${TYPE_LABELS[event.type]}告警，判定 ${event.level}，已消警闭环。触发原因：${event.triggerReason}。`,
          highlights: [
            `VLM 复核：${event.vlm?.conclusion ?? '未触发复核'}`,
            `处置节点 ${event.timeline.length} 个，广播${
              event.broadcastSent ? '已发送' : '未发送'
            }`,
            `现场处置人：${
              patrolMembers.find((member) => member.id === event.assigneeId)?.name ??
              '待指派'
            }`,
          ],
        };
        return {
          ...prev,
          reports: [report, ...prev.reports],
          reviewSamples: sample
            ? [sample, ...prev.reviewSamples]
            : prev.reviewSamples,
          events: prev.events.map((item) =>
            item.id === eventId
              ? {
                  ...item,
                  status: 'closed',
                  reportGenerated: true,
                  updatedAt: nowIso,
                  timeline: [
                    ...item.timeline,
                    makeNode('生成报告 · 闭环', operator, '事件报告已生成，事件闭环'),
                  ],
                }
              : item,
          ),
        };
      });
    },
    [currentUser],
  );

  const acceptTask = useCallback((taskId: string) => {
    setState((prev) => {
      const task = prev.tasks.find((item) => item.id === taskId);
      if (!task || task.status !== 'pending') return prev;
      const member = patrolMembers.find((item) => item.id === task.patrolId);
      return {
        ...prev,
        tasks: prev.tasks.map((item) =>
          item.id === taskId
            ? { ...item, status: 'accepted', acceptAt: new Date().toISOString() }
            : item,
        ),
        events: task.eventId
          ? prev.events.map((event) =>
              event.id === task.eventId
                ? {
                    ...event,
                    updatedAt: new Date().toISOString(),
                    timeline: [
                      ...event.timeline,
                      makeNode('开始处理', member?.name ?? '保安', '已开始处理，正在前往现场'),
                    ],
                  }
                : event,
            )
          : prev.events,
      };
    });
  }, []);

  const arriveTask = useCallback((taskId: string) => {
    setState((prev) => {
      const task = prev.tasks.find((item) => item.id === taskId);
      if (!task) return prev;
      const member = patrolMembers.find((item) => item.id === task.patrolId);
      return {
        ...prev,
        tasks: prev.tasks.map((item) =>
          item.id === taskId
            ? { ...item, status: 'arrived', arriveAt: new Date().toISOString() }
            : item,
        ),
        events: task.eventId
          ? prev.events.map((event) =>
              event.id === task.eventId
                ? {
                    ...event,
                    updatedAt: new Date().toISOString(),
                    timeline: [
                      ...event.timeline,
                      makeNode('到场', member?.name ?? '保安', '已到场打卡'),
                    ],
                  }
                : event,
            )
          : prev.events,
      };
    });
  }, []);

  const completeTask = useCallback((taskId: string, note?: string) => {
    const doneTask = stateRef.current.tasks.find((item) => item.id === taskId);
    const linked = stateRef.current.events.find((item) => item.id === doneTask?.eventId);
    if (linked?.status === 'dispatched') {
      reportAction(linked.id, 'clear', note ?? '现场处置完成');
    }
    setState((prev) => {
      const task = prev.tasks.find((item) => item.id === taskId);
      if (!task) return prev;
      const member = patrolMembers.find((item) => item.id === task.patrolId);
      return {
        ...prev,
        tasks: prev.tasks.map((item) =>
          item.id === taskId
            ? {
                ...item,
                status: 'done',
                doneAt: new Date().toISOString(),
                note: note ?? item.note,
              }
            : item,
        ),
        events: task.eventId
          ? prev.events.map((event) =>
              event.id === task.eventId && event.status === 'dispatched'
                ? {
                    ...event,
                    status: 'cleared',
                    updatedAt: new Date().toISOString(),
                    timeline: [
                      ...event.timeline,
                      makeNode(
                        '现场处置完成',
                        member?.name ?? '保安',
                        note ?? '处置完成，风险已排除',
                      ),
                    ],
                  }
                : event,
            )
          : prev.events,
      };
    });
  }, []);

  const addTaskPhoto = useCallback((taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId ? { ...task, photos: task.photos + 1 } : task,
      ),
    }));
  }, []);

  const setVoiceNote = useCallback((taskId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === taskId ? { ...task, voiceNote: text } : task,
      ),
    }));
  }, []);

  const triggerGuardReminder = useCallback(
    (type: GuardReminderType, buildingId = 'b_gate') => {
      const prev = stateRef.current;
      const campus =
        campuses.find((item) =>
          item.buildings.some((building) => building.id === buildingId),
        ) ??
        campuses.find((item) => item.id === prev.activeCampusId) ??
        campuses[0];
      const building =
        campus.buildings.find((item) => item.id === buildingId) ??
        campus.buildings.find((item) => item.id === 'b_gate') ??
        campus.buildings[0];
      const postMap: Record<string, { guardName: string; areaName: string }> = {
        b_gate: { guardName: '李卫东', areaName: '门卫室值班岗' },
        b_dorm_a: { guardName: '王建平', areaName: '一层门厅值班岗' },
        b_playground: { guardName: '孙立', areaName: '东侧跑道巡逻岗' },
        b_lab: { guardName: '周强', areaName: '一层门厅值班岗' },
        b_canteen: { guardName: '陈志强', areaName: '后厨值班岗' },
        b_gate_w: { guardName: '郑凯', areaName: '门卫室值班岗' },
        b_gym: { guardName: '赵海峰', areaName: '体育馆值班岗' },
      };
      const post = postMap[building.id] ?? {
        guardName: '李卫东',
        areaName: '值班岗',
      };
      const textMap: Record<GuardReminderType, string> = {
        guard_sleep: '疑似睡岗',
        guard_phone: '疑似玩手机',
        guard_absent: '疑似脱岗',
      };
      const now = new Date();
      const nowIso = now.toISOString();
      const reminder: GuardReminder = {
        id: `GR-${String(now.getTime()).slice(-6)}`,
        campusId: campus.id,
        buildingId: building.id,
        buildingName: building.name,
        areaName: post.areaName,
        guardName: post.guardName,
        type,
        status: 'reminded',
        createdAt: nowIso,
        remindSentAt: nowIso,
        appealDeadline: new Date(now.getTime() + 10 * 60000).toISOString(),
        timeline: [
          makeNode(
            '系统现场提醒',
            '系统',
            `检测到${textMap[type]}，先向当班保安本人发出提醒，10 分钟内可申请异议`,
          ),
        ],
      };
      setState((current) => ({
        ...current,
        activeCampusId: campus.id,
        guardReminders: [reminder, ...(current.guardReminders ?? [])],
      }));
      return reminder;
    },
    [],
  );

  const updateGuardReminder = useCallback(
    (reminderId: string, patch: (item: GuardReminder) => GuardReminder) => {
      setState((prev) => ({
        ...prev,
        guardReminders: (prev.guardReminders ?? []).map((item) =>
          item.id === reminderId ? patch(item) : item,
        ),
      }));
    },
    [],
  );

  const guardRespond = useCallback(
    (reminderId: string) => {
      updateGuardReminder(reminderId, (item) =>
        item.status !== 'reminded'
          ? item
          : {
              ...item,
              status: 'answered',
              closedAt: new Date().toISOString(),
              timeline: [
                ...item.timeline,
                makeNode('本人在岗应答', '当班保安', '已点「我在岗」，提醒关闭，不计考核'),
              ],
            },
      );
    },
    [updateGuardReminder],
  );

  const guardAppeal = useCallback(
    (reminderId: string, reason: string, note?: string) => {
      updateGuardReminder(reminderId, (item) =>
        item.status !== 'reminded'
          ? item
          : {
              ...item,
              status: 'appealed',
              appealReason: reason,
              appealNote: note,
              timeline: [
                ...item.timeline,
                makeNode(
                  '申请异议',
                  item.guardName,
                  `异议原因：${reason}${note ? `；补充说明：${note}` : ''}`,
                ),
                makeNode(
                  '转学校安全负责人复核',
                  '系统',
                  '已转学校安全负责人复核，复核期间暂不上报',
                ),
              ],
            },
      );
    },
    [updateGuardReminder],
  );

  const reviewGuardAppeal = useCallback(
    (reminderId: string, accept: boolean) => {
      updateGuardReminder(reminderId, (item) => {
        if (item.status !== 'appealed') return item;
        const nowIso = new Date().toISOString();
        return accept
          ? {
              ...item,
              status: 'appeal_accepted',
              closedAt: nowIso,
              timeline: [
                ...item.timeline,
                makeNode(
                  '学校安全负责人采信异议',
                  '学校安全负责人',
                  '复核片段与排班后采信，标记提醒误报，不计考核',
                ),
              ],
            }
          : {
              ...item,
              status: 'escalated_l1',
              escalatedAt: nowIso,
              timeline: [
                ...item.timeline,
                makeNode(
                  '学校安全负责人不采信异议',
                  '学校安全负责人',
                  '复核后不采信，提醒成立',
                ),
                makeNode(
                  '一级上报',
                  '系统',
                  '主送学校安全负责人，安排顶岗并跟进整改',
                ),
              ],
            };
      });
    },
    [updateGuardReminder],
  );

  const escalateGuardReminder = useCallback(
    (reminderId: string) => {
      updateGuardReminder(reminderId, (item) => {
        const nowIso = new Date().toISOString();
        if (item.status === 'reminded' || item.status === 'appealed') {
          return {
            ...item,
            status: 'escalated_l1',
            escalatedAt: nowIso,
            timeline: [
              ...item.timeline,
              makeNode(
                '超时未恢复，一级上报',
                '系统',
                '主送学校安全负责人核实，安排顶岗并跟进整改',
              ),
            ],
          };
        }
        if (item.status === 'escalated_l1') {
          return {
            ...item,
            status: 'escalated_l2',
            level2At: nowIso,
            timeline: [
              ...item.timeline,
              makeNode(
                '仍未整改，二级上报',
                '系统',
                '上报学校安全负责人 + 区域安全负责人，计入月报考核',
              ),
            ],
          };
        }
        return item;
      });
    },
    [updateGuardReminder],
  );

  const triggerSimulation = useCallback(
    (type?: EventType, buildingId?: string) => {
      const pool = SIMULATIONS.filter(
        (item) =>
          (!type || item.type === type) && (!buildingId || item.buildingId === buildingId),
      );
      const spec = pool.length ? pool[state.sequence % pool.length] : SIMULATIONS[0];
      const sequence = state.sequence + 1;
      const nowMs = Date.now();
      const createdAt = new Date(nowMs).toISOString();
      const silence = matchingSilence(
        state.silences,
        {
          campusId: spec.campusId,
          buildingId: spec.buildingId,
          areaName: spec.areaName,
          type: spec.type,
        },
        nowMs,
      );
      const event: SecurityEvent = {
        id: seedEventId(sequence),
        campusId: spec.campusId,
        buildingId: spec.buildingId,
        buildingName: spec.buildingName,
        areaName: spec.areaName,
        floor: spec.floor,
        type: spec.type,
        level: spec.level,
        status: spec.level === 'L1' ? 'observing' : 'pending',
        confidence: spec.confidence,
        triggerReason: spec.triggerReason,
        source: spec.source,
        cameraId: spec.cameraId,
        scene: spec.scene,
        createdAt,
        updatedAt: createdAt,
        vlm: spec.vlm,
        sensors: {
          smoke: spec.type === 'fire' ? 'triggered' : 'normal',
          temp: spec.type === 'fire' ? 'high' : 'normal',
          tempValue: spec.type === 'fire' ? 68 : 26.4,
          manual: 'idle',
        },
        timeline: [
          makeNode('触发识别', 'AI 视觉引擎', spec.triggerReason),
          makeNode('VLM 复核', '多模态复核服务', spec.vlm.conclusion),
        ],
        assignedPatrolIds: patrolMembers
          .filter((member) => member.campusId === spec.campusId && member.online)
          .slice(0, 2)
          .map((member) => member.id),
        broadcastText: spec.broadcast,
        broadcastSent: spec.level === 'L3' && !silence,
        isDemo: true,
        simulation: true,
        density: spec.density,
        silencedBy: silence?.id,
      };
      if (silence) {
        event.timeline.push(
          makeNode(
            '临时静音',
            '静音规则',
            `命中「${silence.reason}」，本次只留档：不弹窗、不自动广播`,
          ),
        );
      } else if (spec.level === 'L3') {
        event.timeline.push(
          makeNode('自动声光 / 广播', '应急联动', '已触发本地声光与预置广播'),
        );
      }
      event.timeline.push(
        makeNode('待人工确认', '系统', '等待学校安全负责人确认'),
      );
      setState((prev) => ({
        ...prev,
        sequence,
        activeCampusId: event.campusId,
        events: [event, ...prev.events],
      }));
      return event;
    },
    [state.sequence, state.silences],
  );

  const startDrill = useCallback(
    (campusId: string, type: 'fire' | 'evacuation' | 'defense') => {
      const id = `DR-${Date.now().toString().slice(-6)}`;
      const startedAt = new Date().toISOString();
      const name =
        type === 'fire'
          ? '消防疏散演练（实时）'
          : type === 'defense'
            ? '防暴演练（实时）'
            : '防踩踏疏散演练（实时）';
      const labels =
        type === 'fire'
          ? ['发布演练指令', '声光报警启动', '楼层疏散', '到达集合点', '清点人数']
          : type === 'defense'
            ? ['发布演练指令', '一键报警与广播', '安保集结', '封控校门', '控制可疑人员', '清点人员']
            : ['发布演练指令', '声光报警启动', '楼层疏散', '到达集合点', '清点人数'];
      setState((prev) => ({
        ...prev,
        drills: [
          {
            id,
            campusId,
            type,
            name,
            startedAt,
            durationSec: 0,
            evacuated: 0,
            total: type === 'defense' ? 12 : 460,
            status: 'ongoing',
            nodes: labels.map((label, index) => ({
              label,
              time: index === 0 ? nowClock() : '待记录',
              done: index === 0,
            })),
          },
          ...prev.drills,
        ],
      }));
      return id;
    },
    [],
  );

  const finishDrill = useCallback((drillId: string) => {
    setState((prev) => ({
      ...prev,
      drills: prev.drills.map((drill) => {
        if (drill.id !== drillId) return drill;
        const durationSec = Math.max(
          60,
          Math.round((Date.now() - new Date(drill.startedAt).getTime()) / 1000),
        );
        return {
          ...drill,
          status: 'done',
          durationSec,
          evacuated: drill.type === 'defense' ? drill.total : drill.total - 8,
          nodes: drill.nodes.map((node) => ({
            ...node,
            done: true,
            time: node.time.includes('待') ? nowClock() : node.time,
          })),
        };
      }),
    }));
  }, []);

  const createReport = useCallback(
    (type: 'weekly' | 'monthly' | 'drill') => {
      const nowDate = new Date();
      const pad2 = (n: number) => String(n).padStart(2, '0');
      const id = `RP-${pad2(nowDate.getMonth() + 1)}${pad2(nowDate.getDate())}-${pad2(
        nowDate.getHours(),
      )}${pad2(nowDate.getMinutes())}${pad2(nowDate.getSeconds())}${String(
        Date.now(),
      ).slice(-3)}`;
      setState((prev) => {
        const windowDays = type === 'monthly' ? 30 : 7;
        const since = Date.now() - windowDays * 24 * 3600 * 1000;
        const scoped = prev.events.filter(
          (event) =>
            (prev.activeCampusId === 'all' || event.campusId === prev.activeCampusId) &&
            new Date(event.createdAt).getTime() >= since,
        );
        const scopedDevices =
          prev.activeCampusId === 'all'
            ? prev.devices
            : prev.devices.filter((device) => device.campusId === prev.activeCampusId);
        const l3 = scoped.filter((event) => event.level === 'L3');
        const l3Linked = l3.filter((event) => event.broadcastSent).length;
        const closed = scoped.filter(
          (event) => event.status === 'closed' || event.status === 'cleared',
        ).length;
        const falseAlarm = scoped.filter(
          (event) => event.status === 'false_alarm',
        ).length;
        const rate = scoped.length
          ? ((closed / scoped.length) * 100).toFixed(1)
          : '0.0';
        const report = {
          id,
          title:
            type === 'weekly'
              ? '校园安全周报（自动生成）'
              : type === 'monthly'
                ? '安保服务月报（自动生成）'
                : '演练复盘报告（自动生成）',
          type,
          campusId: prev.activeCampusId,
          period:
            type === 'weekly' ? '最近 7 天' : type === 'monthly' ? '最近 30 天' : '最近一次演练',
          createdAt: new Date().toISOString(),
          summary: `统计范围共 ${scoped.length} 条告警，闭环 ${closed} 条，闭环率 ${rate}%，误报 ${falseAlarm} 条。`,
          highlights: [
            `L3 事件 ${l3.length} 条，已联动广播 ${l3Linked} 条`,
            `待处置 ${scoped.filter((event) => ACTIVE_STATUSES.includes(event.status)).length} 条`,
            `设备在线率 ${
              scopedDevices.length
                ? Math.round(
                    (scopedDevices.filter((device) => device.status === 'online').length /
                      scopedDevices.length) *
                      100,
                  )
                : 0
            }%`,
          ],
        };
        return { ...prev, reports: [report, ...prev.reports] };
      });
      return id;
    },
    [],
  );

  const createWorkOrder = useCallback((deviceId: string) => {
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((device) =>
        device.id === deviceId
          ? {
              ...device,
              workOrder: {
                id: `WO-${2600 + prev.devices.filter((item) => item.workOrder).length}`,
                status: 'open',
                owner: '运维组 · 王工',
                createdAt: new Date().toISOString(),
              },
            }
          : device,
      ),
    }));
  }, []);

  const resolveWorkOrder = useCallback((deviceId: string) => {
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((device) =>
        device.id === deviceId && device.workOrder
          ? {
              ...device,
              status: 'online',
              lastSeen: new Date().toISOString(),
              workOrder: { ...device.workOrder, status: 'done' },
            }
          : device,
      ),
    }));
  }, []);

  const updateThresholds = useCallback((patch: Partial<ThresholdConfig>) => {
    setState((prev) => ({
      ...prev,
      thresholds: { ...prev.thresholds, ...patch },
    }));
  }, []);

  const createSilence = useCallback(
    (input: {
      campusId: string;
      buildingId?: string;
      buildingName?: string;
      areaName?: string;
      type?: EventType;
      durationMinutes: number;
      reason: string;
    }): AlertSilence | undefined => {
      const user = currentUser;
      if (!user || (user.role !== 'safety' && user.role !== 'ops')) {
        return undefined;
      }
      if (user.role === 'safety' && input.campusId !== user.campusId) {
        return undefined;
      }
      const now = new Date();
      const minutes = Math.max(5, Math.round(input.durationMinutes));
      const silence: AlertSilence = {
        id: `SI-${now.getTime().toString().slice(-7)}`,
        campusId: input.campusId,
        buildingId: input.buildingId || undefined,
        buildingName: input.buildingName || undefined,
        areaName: input.areaName || undefined,
        type: input.type || undefined,
        reason: input.reason.trim() || '现场工作临时静音',
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + minutes * 60000).toISOString(),
        createdBy: user.name,
      };
      setState((prev) => ({
        ...prev,
        silences: [silence, ...prev.silences],
      }));
      return silence;
    },
    [currentUser],
  );

  const endSilence = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      silences: prev.silences.filter((silence) => silence.id !== id),
    }));
  }, []);

  const findSilenceForEvent = useCallback(
    (event: SecurityEvent) => matchingSilence(state.silences, event),
    [state.silences],
  );

  const addReviewSample = useCallback(
    (eventId: string): ReviewSample | undefined => {
      const user = currentUser;
      if (!user || (user.role !== 'safety' && user.role !== 'ops')) {
        return undefined;
      }
      const event = state.events.find((item) => item.id === eventId);
      if (!event) return undefined;
      const existing = state.reviewSamples.find(
        (sample) => sample.eventId === eventId,
      );
      if (existing) return existing;
      const nowIso = new Date().toISOString();
      const label: ReviewLabel =
        event.status === 'false_alarm' ? 'false_alarm' : 'true_alarm';
      const sample = buildReviewSample(
        event,
        label,
        'manual',
        state.reviewSamples.length + 1,
        nowIso,
      );
      setState((prev) =>
        prev.reviewSamples.some((item) => item.eventId === eventId)
          ? prev
          : { ...prev, reviewSamples: [sample, ...prev.reviewSamples] },
      );
      return sample;
    },
    [currentUser, state.events, state.reviewSamples],
  );

  const setReviewSampleStatus = useCallback(
    (id: string, status: ReviewSampleStatus) => {
      const user = currentUser;
      if (!user || (user.role !== 'safety' && user.role !== 'ops')) {
        return;
      }
      setState((prev) => ({
        ...prev,
        reviewSamples: prev.reviewSamples.map((sample) =>
          sample.id === id
            ? { ...sample, status, updatedAt: new Date().toISOString() }
            : sample,
        ),
      }));
    },
    [currentUser],
  );

  const resetDemo = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setState((prev) => ({
      ...seedState(),
      currentUserId: prev.currentUserId,
      activeCampusId: prev.activeCampusId,
    }));
  }, []);

  const createInspectionTask = useCallback(
    (input: { campusId: string; patrolId: string; title: string; location: string }) => {
      const id = `TK-${Date.now().toString().slice(-6)}`;
      setState((prev) => ({
        ...prev,
        tasks: [
          {
            id,
            kind: 'inspection',
            campusId: input.campusId,
            patrolId: input.patrolId,
            title: input.title,
            location: input.location,
            status: 'pending',
            priority: 'normal',
            createdAt: new Date().toISOString(),
            photos: 0,
          },
          ...prev.tasks,
        ],
      }));
      return id;
    },
    [],
  );

  const escalateEvent = useCallback((eventId: string, manual = false) => {
    setState((prev) => {
      const event = prev.events.find((item) => item.id === eventId);
      if (!event) return prev;
      const user = users.find((item) => item.id === prev.currentUserId);

      if (manual) {
        // 人工「升级督办」：学校安全负责人或区域安全负责人可把进行中的事件升级督办
        const allowedRole = user?.role === 'safety' || user?.role === 'ops';
        if (!user || !allowedRole) return prev;
        if (user.role === 'safety' && !prev.perms.safetyEscalate) return prev;
        const activeStatus = ['pending', 'observing', 'dispatched'];
        if (!activeStatus.includes(event.status)) return prev;
        if (event.timeline.some((node) => node.title === '升级督办')) return prev;
        const target = ROLE_LABELS.ops ?? '区域安全负责人';
        return {
          ...prev,
          events: prev.events.map((item) =>
            item.id === eventId
              ? {
                  ...item,
                  escalatedAt: new Date().toISOString(),
                  escalationNotified: true,
                  timeline: [
                    ...item.timeline,
                    makeNode(
                      '升级督办',
                      user.name,
                      `已人工升级督办，通知${target}跟进`,
                    ),
                  ],
                }
              : item,
          ),
        };
      }

      // 超时自动升级：仅处理仍未确认的告警
      if (event.status !== 'pending' || event.escalatedAt) return prev;
      if (event.isDemo && !event.simulation) return prev;
      const target = ROLE_LABELS[prev.thresholds.escalateTo] ?? '上级';
      return {
        ...prev,
        events: prev.events.map((item) =>
          item.id === eventId
            ? {
                ...item,
                escalatedAt: new Date().toISOString(),
                escalationNotified: true,
                timeline: [
                  ...item.timeline,
                  makeNode(
                    '超时升级',
                    '系统',
                    `超过 ${prev.thresholds.escalateSeconds} 秒未确认，已通知${target}`,
                  ),
                ],
              }
            : item,
        ),
      };
    });
  }, []);

  const eventById = useCallback(
    (eventId: string) => state.events.find((event) => event.id === eventId),
    [state.events],
  );

  const value: AppStore = {
    state,
    campuses,
    users,
    currentUser,
    activeCampus,
    visibleEvents,
    metrics,
    patrolMembers,
    login,
    logout,
    switchUser,
    setActiveCampus,
    updatePerms,
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    transferToField,
    markFalseAlarm,
    clearEvent,
    generateEventReport,
    acceptTask,
    arriveTask,
    completeTask,
    addTaskPhoto,
    setVoiceNote,
    triggerSimulation,
    triggerGuardReminder,
    guardRespond,
    guardAppeal,
    reviewGuardAppeal,
    escalateGuardReminder,
    startDrill,
    finishDrill,
    createReport,
    updateThresholds,
    createWorkOrder,
    resolveWorkOrder,
    createInspectionTask,
    escalateEvent,
    createSilence,
    endSilence,
    findSilenceForEvent,
    addReviewSample,
    setReviewSampleStatus,
    resetDemo,
    eventById,
    bridgeStatus,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export const useAppStore = (): AppStore => {
  const store = useContext(StoreContext);
  if (!store) throw new Error('AppStoreProvider missing');
  return store;
};
