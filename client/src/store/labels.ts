import type { AlarmLevel, EventStatus, EventType, Role } from './types';

export const LEVEL_LABELS: Record<AlarmLevel, string> = {
  L1: 'L1 蓝色 · 仅记录',
  L2: 'L2 黄色 · 待确认',
  L3: 'L3 红色 · 立即处置',
};

export const LEVEL_RULES: Record<AlarmLevel, string> = {
  L1: '低置信：仅记录，不打扰值班员',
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

export const STATUS_STYLES: Record<EventStatus, string> = {
  pending: 'border-status-pending/40 bg-status-pending/10 text-status-pending',
  observing: 'border-info/40 bg-info/10 text-info',
  dispatched: 'border-destructive/40 bg-destructive/12 text-destructive',
  cleared: 'border-border bg-muted text-muted-foreground',
  closed: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
  false_alarm: 'border-border bg-muted/60 text-muted-foreground',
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

/** 值班员看得懂的大白话说明：每个告警类型发生了什么。 */
export const TYPE_PLAIN: Record<EventType, string> = {
  fire: '看到明火了，要马上处理',
  smoke: '看到冒烟，先确认是不是真着火',
  crowd: '人太多太挤，小心踩踏',
  fall: '有人摔倒了，快去看看',
  intrusion: '有人闯进不该进的地方',
  device: '设备好像坏了或被挡住了',
  guard_phone: '值班保安在看手机',
  guard_sleep: '值班保安好像睡着了',
  guard_absent: '值班保安人不在岗',
  health_risk: '有人身体不舒服，可能晕倒',
  vehicle_intrusion: '有车硬闯校门，快通知门岗',
  vehicle_speed: '有车在校内开太快',
  conflict: '有人推搡打架，快广播劝开',
};

export const ROLE_LABELS: Record<Role, string> = {
  duty: '监控中心值班员',
  patrol: '巡检保安',
  safety: '学校安全负责人',
  ops: '项目经理 / 运营',
};

export const ROLE_HOME_HINT: Record<Role, string> = {
  duty: '接警、确认、广播、派单、消警',
  patrol: '响应处理、到场打卡、回传、处置完成',
  safety: '风险、演练、报告、隐患跟进',
  ops: '多校区看板、响应时效、闭环率',
};

/** 各角色登录 / 切换后的落地页。 */
export const ROLE_HOME_PATH: Record<Role, string> = {
  duty: '/',
  patrol: '/mobile',
  safety: '/',
  ops: '/operations',
};

export const STORAGE_KEY = 'campus-safety-state-v1';
