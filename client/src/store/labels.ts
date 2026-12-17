import type { AlarmLevel, EventStatus, EventType, PatrolTask, Role } from './types';

type TaskStatus = PatrolTask['status'];

export const LEVEL_LABELS: Record<AlarmLevel, string> = {
  L1: 'L1 蓝色 · 仅记录',
  L2: 'L2 黄色 · 待确认',
  L3: 'L3 红色 · 立即处置',
};

export const LEVEL_RULES: Record<AlarmLevel, string> = {
  L1: '低置信：仅记录，不打扰负责人',
  L2: '中置信：VLM 复核 + 人工确认后处置',
  L3: '高置信：自动触发声光与预置广播，可一键消警',
};

export const LEVEL_STYLES: Record<AlarmLevel, string> = {
  L1: 'border-status-l1/35 bg-status-l1/10 text-status-l1',
  L2: 'border-status-l2/35 bg-status-l2/10 text-status-l2',
  L3: 'border-status-l3/40 bg-status-l3/15 text-status-l3',
};

export const STATUS_LABELS: Record<EventStatus, string> = {
  pending: '待处理',
  observing: '先记下',
  dispatched: '处理中',
  cleared: '已消警',
  closed: '已处理完',
  false_alarm: '误报',
};

/**
 * 状态颜色按「处理进度」统一分四档，全站一致：
 * 未处理 = 红，先记下 / 待办 = 黄，处理中 = 蓝，已通过 / 已完成 = 绿，误报 / 已关闭 = 灰。
 */
export const STATUS_STYLES: Record<EventStatus, string> = {
  pending: 'border-status-l3/40 bg-status-l3/10 text-status-l3',
  observing: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  dispatched: 'border-primary/40 bg-primary/10 text-primary',
  cleared: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
  closed: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
  false_alarm: 'border-border bg-muted text-muted-foreground',
};

/** 列表行 / 卡片左侧色条，与 STATUS_STYLES 同一档颜色 */
export const STATUS_ACCENT: Record<EventStatus, string> = {
  pending: 'border-l-status-l3',
  observing: 'border-l-status-l2',
  dispatched: 'border-l-primary',
  cleared: 'border-l-status-closed',
  closed: 'border-l-status-closed',
  false_alarm: 'border-l-muted-foreground/40',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: '待处理',
  accepted: '处理中',
  arrived: '已到场',
  done: '已完成',
};

export const TASK_STATUS_STYLES: Record<TaskStatus, string> = {
  pending: 'border-status-l3/40 bg-status-l3/10 text-status-l3',
  accepted: 'border-primary/40 bg-primary/10 text-primary',
  arrived: 'border-info/40 bg-info/10 text-info',
  done: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
};

export const TASK_STATUS_ACCENT: Record<TaskStatus, string> = {
  pending: 'border-l-status-l3',
  accepted: 'border-l-primary',
  arrived: 'border-l-info',
  done: 'border-l-status-closed',
};

export const TYPE_LABELS: Record<EventType, string> = {
  fire: '明火',
  smoke: '烟雾',
  crowd: '人群密度',
  fall: '跌倒',
  intrusion: '违规闯入',
  device: '设备异常',
  guard_phone: '保安玩手机',
  guard_sleep: '保安睡岗',
  guard_absent: '保安脱岗',
  health_risk: '健康风险',
  vehicle_intrusion: '车辆闯入',
  vehicle_speed: '车辆超速',
  conflict: '疑似冲突',
};

/** 一线保安和负责人看得懂的大白话说明：每个告警类型发生了什么。 */
export const TYPE_PLAIN: Record<EventType, string> = {
  fire: '看到明火了，要马上处理',
  smoke: '看到冒烟，先确认是不是真着火',
  crowd: '人太多太挤，小心踩踏',
  fall: '有人摔倒了，快去看看',
  intrusion: '有人闯进不该进的地方',
  device: '设备好像坏了或被挡住了',
  guard_phone: '当班保安在看手机',
  guard_sleep: '当班保安好像睡着了',
  guard_absent: '当班保安人不在岗',
  health_risk: '有人身体不舒服，可能晕倒',
  vehicle_intrusion: '有车硬闯校门，快通知门岗',
  vehicle_speed: '有车在校内开太快',
  conflict: '有人推搡打架，快广播劝开',
};

export const ROLE_LABELS: Record<Role, string> = {
  patrol: '保安',
  safety: '学校安全负责人',
  ops: '区域安全负责人',
};

export const ROLE_HOME_HINT: Record<Role, string> = {
  patrol: '接单、到场处置、拍照回传；在岗应答与异议',
  safety: '本校告警处置、派单调度、在岗复核与隐患闭环',
  ops: '多校区统筹、区域考核、阈值与权限管理',
};

/** 各角色登录 / 切换后的落地页。 */
export const ROLE_HOME_PATH: Record<Role, string> = {
  patrol: '/mobile',
  safety: '/',
  ops: '/operations',
};

export const STORAGE_KEY = 'campus-safety-state-v1';
