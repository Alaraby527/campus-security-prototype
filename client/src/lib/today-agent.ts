import type {
  AppUser,
  Campus,
  DashboardMetrics,
  DutyShift,
  GuardReminder,
  PatrolMember,
  PatrolTask,
  Role,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';
import { ROLE_LABELS, STATUS_LABELS, TYPE_LABELS, TYPE_PLAIN } from '@/store/labels';

export type BriefPeriod = 'morning' | 'midday' | 'evening';

export interface TodayInput {
  role: Role;
  user: AppUser | null;
  now: number;
  campusLabel: string;
  campuses: Campus[];
  activeCampusId: string;
  /** 当前角色可见的事件（保安 / 学校安全负责人按校区，区域安全负责人为全域） */
  events: SecurityEvent[];
  /** 仅区域安全负责人做校区对比时使用 */
  allEvents: SecurityEvent[];
  devices: SecurityDevice[];
  allDevices: SecurityDevice[];
  tasks: PatrolTask[];
  myTasks: PatrolTask[];
  openTasks: PatrolTask[];
  topTask?: PatrolTask;
  activeEvents: SecurityEvent[];
  topEvent?: SecurityEvent;
  pendingConfirmCount: number;
  member?: PatrolMember;
  activeReminder?: GuardReminder;
  guardReminders: GuardReminder[];
  dutyShifts: DutyShift[];
  patrolMembers: PatrolMember[];
  metrics: DashboardMetrics;
}

export interface TodayStat {
  label: string;
  value: string;
  hint: string;
  tone: 'default' | 'ok' | 'warn' | 'danger';
}

export interface TodayBrief {
  period: BriefPeriod;
  periodLabel: string;
  generatedLabel: string;
  headline: string;
  summary: string;
  stats: TodayStat[];
  whyPrimary: string;
  agentDid: string[];
  watching: { title: string; detail: string; status: 'ok' | 'watch' | 'alert' }[];
  rhythm: { time: string; label: string; done: boolean; active: boolean }[];
  suggestions: string[];
}

export interface DailyReport {
  title: string;
  periodTag: string;
  generatedAt: string;
  status: 'auto' | 'draft';
  sections: { heading: string; lines: string[] }[];
  fullText: string;
}

export interface MemoryFact {
  id: string;
  category: '身份' | '班次' | '负责区域' | '偏好' | '通知' | '近期关注';
  title: string;
  value: string;
}

const ACTIVE_STATUSES = ['pending', 'observing', 'dispatched'];

const pad = (value: number): string => String(value).padStart(2, '0');

const clockOf = (value: string | number): string => {
  const d = new Date(value);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const sameDay = (value: string | number, now: number): boolean => {
  const a = new Date(value);
  const b = new Date(now);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
};

const hourOf = (now: number): number => new Date(now).getHours();

export const periodOfNow = (now: number): BriefPeriod => {
  const hour = hourOf(now);
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 18) return 'midday';
  return 'evening';
};

const greetingOf = (hour: number): string => {
  if (hour < 5) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
};

const activeOf = (events: SecurityEvent[]): SecurityEvent[] =>
  events.filter((event) => ACTIVE_STATUSES.includes(event.status));

const offlineOf = (devices: SecurityDevice[]): number =>
  devices.filter((device) => device.status !== 'online').length;

const dutyOnline = (dutyShifts: DutyShift[]): { online: number; total: number } => ({
  online: dutyShifts.filter((item) => item.status === 'online').length,
  total: dutyShifts.length,
});

const campusShort = (campuses: Campus[], campusId: string): string =>
  campuses.find((item) => item.id === campusId)?.shortName ?? '本校区';

const reportsSuffix = (input: TodayInput): string => {
  const role = input.role;
  if (role === 'patrol') return `${input.campusLabel}保安值守日报`;
  if (role === 'ops') return '多校区安全运营日报';
  return `${input.campusLabel}校园安全日报`;
};

export const buildTodayBrief = (input: TodayInput): TodayBrief => {
  const { role, user, now, campusLabel } = input;
  const hour = hourOf(now);
  const period = periodOfNow(now);
  const periodLabel =
    period === 'morning' ? '晨间简报' : period === 'midday' ? '午间更新' : '晚间简报';
  const generatedLabel =
    period === 'morning'
      ? '07:30 自动生成'
      : period === 'midday'
        ? '12:30 自动刷新'
        : '20:30 自动生成';
  const greeting = greetingOf(hour);
  const name = user?.name ?? '';
  const activeEvents = input.activeEvents;
  const activeCount = activeEvents.length;
  const pendingConfirm = input.pendingConfirmCount;
  const scopedEvents = input.events;
  const todayEvents = scopedEvents.filter(
    (event) => sameDay(event.createdAt, now) && event.status !== 'false_alarm',
  );
  const closedToday = todayEvents.filter(
    (event) => event.status === 'closed' || event.status === 'cleared',
  ).length;
  const devices = input.devices;
  const onlineDevices = devices.filter((device) => device.status === 'online').length;
  const offlineDevices = offlineOf(devices);
  const duty = dutyOnline(input.dutyShifts);
  const pendingReminderCount = input.guardReminders.filter(
    (item) => item.status === 'reminded' || item.status === 'appealed',
  ).length;

  const headline = (() => {
    if (role === 'patrol') {
      if (input.activeReminder) return `${greeting}，${name}。有一项在岗提醒需要你确认。`;
      if (input.openTasks.length > 0)
        return `${greeting}，${name}。今天有 ${input.openTasks.length} 项巡检待处理。`;
      return `${greeting}，${name}。今天任务都已处理完。`;
    }
    if (input.topEvent) {
      if (input.topEvent.level === 'L3')
        return `${greeting}，${name}。${campusLabel}有 1 条 L3 事件需要关注。`;
      return `${greeting}，${name}。现在有 ${activeCount} 条告警在跟进。`;
    }
    return `${greeting}，${name}。目前安全态势平稳。`;
  })();

  const summary = (() => {
    if (role === 'patrol') {
      if (input.activeReminder) {
        return `系统在 ${clockOf(input.activeReminder.createdAt)} 发现${input.activeReminder.buildingName} · ${input.activeReminder.areaName}在岗异常，先提醒你本人说明情况。`;
      }
      if (input.topTask) {
        return `我把今天的 ${input.myTasks.length} 项巡检按优先级排好了，最紧急的是「${input.topTask.title}」，建议先处理这一项。`;
      }
      return '今天没有未完成的任务。我会继续盯着在岗状态和新派单，有变化直接提醒你。';
    }
    if (role === 'ops') {
      const riskCampus = input.topEvent
        ? campusShort(input.campuses, input.topEvent.campusId)
        : null;
      return `我汇总了 ${input.campuses.length} 个校区的告警、设备与值班状态${
        riskCampus ? `，当前风险最高的是${riskCampus}` : ''
      }，${activeEvents.length} 条活跃告警里有 ${pendingConfirm} 条待确认。`;
    }
    if (input.topEvent) {
      return `我把今天 ${todayEvents.length} 条有效告警和 ${devices.length} 台设备都过了一遍，当前还有 ${activeCount} 条活跃告警、${pendingConfirm} 条待确认。`;
    }
    return `今天有效告警 ${todayEvents.length} 条，已闭环 ${closedToday} 条；${onlineDevices}/${devices.length} 台设备在线。`;
  })();

  const stats: TodayStat[] = (() => {
    if (role === 'patrol') {
      const done = input.myTasks.filter((task) => task.status === 'done').length;
      return [
        {
          label: '待处理任务',
          value: String(input.openTasks.length),
          hint: `共 ${input.myTasks.length} 项`,
          tone: input.openTasks.length > 0 ? 'warn' : 'ok',
        },
        {
          label: '已完成',
          value: String(done),
          hint: '今日巡检',
          tone: done > 0 ? 'ok' : 'default',
        },
        {
          label: '设备在线',
          value: `${onlineDevices}/${devices.length}`,
          hint: offlineDevices > 0 ? `${offlineDevices} 台离线` : '全部在线',
          tone: offlineDevices > 0 ? 'warn' : 'ok',
        },
      ];
    }
    if (role === 'ops') {
      return [
        {
          label: '覆盖校区',
          value: String(input.campuses.length),
          hint: '全域总览',
          tone: 'default',
        },
        {
          label: '活跃告警',
          value: String(activeCount),
          hint: `${pendingConfirm} 条待确认`,
          tone: activeCount > 0 ? 'warn' : 'ok',
        },
        {
          label: '设备在线',
          value: `${onlineDevices}/${devices.length}`,
          hint: offlineDevices > 0 ? `${offlineDevices} 台离线` : '全部在线',
          tone: offlineDevices > 0 ? 'warn' : 'ok',
        },
      ];
    }
    return [
      {
        label: '活跃告警',
        value: String(activeCount),
        hint: `${pendingConfirm} 条待确认`,
        tone: activeCount > 0 ? 'warn' : 'ok',
      },
      {
        label: '今日闭环',
        value: String(closedToday),
        hint: `有效告警 ${todayEvents.length} 条`,
        tone: closedToday > 0 ? 'ok' : 'default',
      },
      {
        label: '设备在线',
        value: `${onlineDevices}/${devices.length}`,
        hint: offlineDevices > 0 ? `${offlineDevices} 台离线` : '全部在线',
        tone: offlineDevices > 0 ? 'warn' : 'ok',
      },
    ];
  })();

  const whyPrimary = (() => {
    if (role === 'patrol') {
      if (input.activeReminder) {
        return `${clockOf(input.activeReminder.createdAt)} 在${input.activeReminder.buildingName} · ${input.activeReminder.areaName}检测到「${TYPE_PLAIN[input.activeReminder.type]}」，按在岗规则先提醒本人，超时才往上报。`;
      }
      if (input.topTask) {
        return `该任务${input.topTask.priority === 'high' ? '为高优先级' : '还未开始'}，截止时间在交接班前；先处理它可避免漏检。`;
      }
      return '当前没有需要马上处理的事项，我会继续盯守在岗和设备状态。';
    }
    if (input.topEvent) {
      const elapsedMin = Math.max(
        1,
        Math.floor((now - new Date(input.topEvent.createdAt).getTime()) / 60000),
      );
      return `${input.topEvent.level} ${TYPE_LABELS[input.topEvent.type]}事件已持续 ${elapsedMin} 分钟，状态为「${STATUS_LABELS[input.topEvent.status]}」${
        input.topEvent.assigneeId ? '，已有人接单' : '，还没人接单'
      }；${input.topEvent.triggerReason ? `触发依据：${input.topEvent.triggerReason}` : '建议先看现场确认'}。`;
    }
    return '当前没有活跃告警，常规巡检结果会在早晚报里汇总给你。';
  })();

  const agentDid: string[] = (() => {
    const list: string[] = [];
    if (role === 'patrol') {
      list.push(`按优先级整理好今天的 ${input.myTasks.length} 项巡检任务`);
      list.push(
        `核对了设备状态：${onlineDevices}/${devices.length} 台在线${
          offlineDevices > 0 ? `，标出 ${offlineDevices} 台离线` : ''
        }`,
      );
      if (input.activeReminder) {
        list.push(
          `在 ${clockOf(input.activeReminder.createdAt)} 触发在岗提醒，并保留了申诉入口`,
        );
      }
      list.push(`自动生成「${periodLabel}」和今日值守日报草稿`);
      return list;
    }
    if (role === 'ops') {
      const riskCampus = input.topEvent
        ? `${campusShort(input.campuses, input.topEvent.campusId)}（${input.topEvent.level} ${
            TYPE_LABELS[input.topEvent.type]
          }）`
        : '无';
      list.push(`汇总 ${input.campuses.length} 个校区 ${scopedEvents.length} 条事件`);
      list.push(`标出当前风险最高校区：${riskCampus}`);
      list.push(
        `核对了 ${devices.length} 台设备，发现 ${offlineDevices} 台离线并归到对应校区`,
      );
      list.push(`自动生成跨校区运营日报草稿`);
      return list;
    }
    list.push(`按等级汇总今天的 ${todayEvents.length} 条有效告警`);
    list.push(`标出 ${pendingConfirm} 条待确认告警，并给出处置顺序`);
    list.push(
      `核对了 ${devices.length} 台设备：${onlineDevices} 台在线${
        offlineDevices > 0 ? `，${offlineDevices} 台离线` : ''
      }`,
    );
    list.push(`自动生成「${periodLabel}」和校园安全日报草稿`);
    return list;
  })();

  const watching: TodayBrief['watching'] = (() => {
    const list: TodayBrief['watching'] = [];
    if (role === 'patrol') {
      list.push({
        title: '在岗状态',
        detail: input.activeReminder
          ? `1 条提醒待确认 · ${clockOf(input.activeReminder.createdAt)} 触发`
          : '在线 · 实时监测中',
        status: input.activeReminder ? 'alert' : 'ok',
      });
      list.push({
        title: '设备在线率',
        detail: `${onlineDevices}/${devices.length} 在线${
          offlineDevices > 0 ? ` · ${offlineDevices} 台离线` : ''
        }`,
        status: offlineDevices > 0 ? 'watch' : 'ok',
      });
      list.push({
        title: '未完成巡检',
        detail:
          input.openTasks.length > 0
            ? `${input.openTasks.length} 项待处理 · 交接班前`
            : '已全部完成',
        status: input.openTasks.length > 0 ? 'watch' : 'ok',
      });
      return list;
    }
    list.push({
      title: role === 'ops' ? '各校区告警' : '告警盯守',
      detail:
        activeCount > 0
          ? `${activeCount} 条活跃 · ${pendingConfirm} 条待确认`
          : '当前无活跃告警',
      status: activeCount > 0 ? 'watch' : 'ok',
    });
    list.push({
      title: '设备在线率',
      detail: `${onlineDevices}/${devices.length} 在线${
        offlineDevices > 0 ? ` · ${offlineDevices} 台离线` : ''
      }`,
      status: offlineDevices > 0 ? 'watch' : 'ok',
    });
    list.push({
      title: role === 'ops' ? '值班岗位' : '在岗抽查',
      detail: `${duty.online}/${duty.total} 个岗位在线${
        pendingReminderCount > 0 ? ` · ${pendingReminderCount} 条提醒待处理` : ''
      }`,
      status: pendingReminderCount > 0 || duty.online < duty.total ? 'watch' : 'ok',
    });
    if (role === 'ops') {
      list.push({
        title: '跨校风险',
        detail: input.topEvent
          ? `${campusShort(input.campuses, input.topEvent.campusId)} · ${
              input.topEvent.level
            } ${TYPE_LABELS[input.topEvent.type]}`
          : '各校区平稳',
        status: input.topEvent ? (input.topEvent.level === 'L3' ? 'alert' : 'watch') : 'ok',
      });
    }
    return list;
  })();

  const rhythm: TodayBrief['rhythm'] = [
    { time: '07:30', label: '晨间简报', done: hour >= 7 || hour < 5, active: period === 'morning' },
    { time: '12:30', label: '午间刷新', done: hour >= 12 || hour < 5, active: period === 'midday' },
    { time: '20:30', label: '晚报 + 日报', done: hour >= 20 || hour < 5, active: period === 'evening' },
  ];

  const suggestions = (() => {
    if (role === 'patrol') return ['今天有哪些任务？', '生成我的值守日报', '怎么申请异议？', '打给值班室'];
    if (role === 'ops') return ['今天哪个校区风险最高？', '生成跨校区日报', '今天误报情况怎么样？', '还有哪些待确认告警？'];
    return ['为什么判为 L3？', '生成今日安全日报', '今天还有哪些待处理？', '派最近的保安去现场'];
  })();

  return {
    period,
    periodLabel,
    generatedLabel,
    headline,
    summary,
    stats,
    whyPrimary,
    agentDid,
    watching,
    rhythm,
    suggestions,
  };
};

export const buildDailyReport = (input: TodayInput): DailyReport => {
  const { role, user, now, campusLabel } = input;
  const hour = hourOf(now);
  const period = periodOfNow(now);
  const isNight = hour >= 20 || hour < 5;
  const status: DailyReport['status'] = isNight ? 'auto' : 'draft';
  const dateLabel = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  }).format(new Date(now));
  const title = `${reportsSuffix(input)} · ${dateLabel}`;
  const periodTag = isNight ? '晚间已生成' : '实时草稿';
  const generatedAt = isNight ? '20:30 自动汇总' : `${pad(hour)}:${pad(new Date(now).getMinutes())} 自动更新`;
  const scopedEvents = input.events;
  const todayEvents = scopedEvents.filter(
    (event) => sameDay(event.createdAt, now) && event.status !== 'false_alarm',
  );
  const closedToday = todayEvents.filter(
    (event) => event.status === 'closed' || event.status === 'cleared',
  ).length;
  const devices = input.devices;
  const onlineDevices = devices.filter((device) => device.status === 'online').length;
  const offlineDevices = devices.filter((device) => device.status !== 'online');
  const duty = dutyOnline(input.dutyShifts);
  const pendingReminders = input.guardReminders.filter(
    (item) => item.status === 'reminded' || item.status === 'appealed',
  );

  const sections: DailyReport['sections'] = [];

  if (role === 'patrol') {
    const doneTasks = input.myTasks.filter((task) => task.status === 'done').length;
    sections.push({
      heading: '今日概况',
      lines: [
        `巡检任务 ${input.myTasks.length} 项：已完成 ${doneTasks} 项，未完成 ${input.openTasks.length} 项。`,
        `设备在线 ${onlineDevices}/${devices.length} 台${
          offlineDevices.length > 0 ? `，${offlineDevices.length} 台离线` : ''
        }。`,
        input.activeReminder
          ? `在岗提醒：1 条待确认（${input.activeReminder.buildingName} · ${input.activeReminder.areaName}，${clockOf(input.activeReminder.createdAt)} 触发）。`
          : '在岗提醒：当前无待确认提醒。',
      ],
    });
    sections.push({
      heading: '重点事项',
      lines:
        input.openTasks.length > 0
          ? input.openTasks
              .slice(0, 4)
              .map(
                (task) =>
                  `${task.title}（${task.location}，${task.priority === 'high' ? '高优先级' : '常规'}，${clockOf(task.createdAt)} 创建）`,
              )
          : ['今日巡检任务已全部完成。'],
    });
    sections.push({
      heading: '风险与建议',
      lines: [
        offlineDevices.length > 0
          ? `有 ${offlineDevices.length} 台设备离线，建议在交接班前核实并报修。`
          : '设备运行正常，未发现离线设备。',
        input.openTasks.length > 0
          ? `建议交接班前完成「${input.openTasks[0].title}」，剩余任务在交接班时同步给下一班。`
          : '无遗留任务，按计划交接班即可。',
      ],
    });
    sections.push({
      heading: '给下一班',
      lines:
        input.openTasks.length > 0
          ? input.openTasks.slice(0, 4).map((task) => `${task.title} · ${task.location}`)
          : ['无遗留任务。'],
    });
  } else if (role === 'ops') {
    const activeEvents = activeOf(input.events);
    const activeAll = activeOf(input.allEvents.length > 0 ? input.allEvents : input.events);
    const campusLines = input.campuses.map((campus) => {
      const campusEvents = activeAll.filter((event) => event.campusId === campus.id);
      const campusDevices = input.allDevices.filter((device) => device.campusId === campus.id);
      const campusOffline = campusDevices.filter((device) => device.status !== 'online').length;
      const campusDuty = input.dutyShifts.filter((item) => item.campusId === campus.id);
      const campusDutyOnline = campusDuty.filter((item) => item.status === 'online').length;
      return `${campus.shortName}：活跃告警 ${campusEvents.length} 条，设备离线 ${campusOffline} 台，值班在线 ${campusDutyOnline}/${campusDuty.length} 人。`;
    });
    const totalOnline = input.allDevices.filter((device) => device.status === 'online').length;
    sections.push({
      heading: '全域概况',
      lines: [
        `覆盖 ${input.campuses.length} 个校区，当前活跃告警 ${activeEvents.length} 条，其中待确认 ${input.pendingConfirmCount} 条。`,
        `设备在线 ${totalOnline}/${input.allDevices.length} 台；值班岗位在线 ${duty.online}/${duty.total} 个。`,
      ],
    });
    sections.push({ heading: '各校区情况', lines: campusLines });
    sections.push({
      heading: '重点关注',
      lines:
        input.topEvent
          ? [
              `${campusShort(input.campuses, input.topEvent.campusId)} · ${input.topEvent.buildingName} ${TYPE_LABELS[input.topEvent.type]}（${input.topEvent.level}，${STATUS_LABELS[input.topEvent.status]}）。`,
              ...(input.topEvent.triggerReason
                ? [`触发依据：${input.topEvent.triggerReason}`]
                : []),
            ]
          : ['当前没有需要立即处理的跨校事件。'],
    });
    const offlineByCampus = input.campuses
      .map((campus) => ({
        name: campus.shortName,
        count: input.allDevices.filter(
          (device) => device.campusId === campus.id && device.status !== 'online',
        ).length,
      }))
      .filter((item) => item.count > 0);
    sections.push({
      heading: '建议',
      lines: [
        offlineByCampus.length > 0
          ? `优先跟进离线设备：${offlineByCampus.map((item) => `${item.name} ${item.count} 台`).join('、')}。`
          : '各校区设备在线正常，保持例行巡检。',
        input.topEvent
          ? `持续盯守${campusShort(input.campuses, input.topEvent.campusId)} ${input.topEvent.buildingName}事件处置进度，超时即升级提醒。`
          : '保持跨校区实时盯守，有变化会主动提醒。',
      ],
    });
  } else {
    const activeEvents = input.activeEvents;
    sections.push({
      heading: '今日概况',
      lines: [
        `今日有效告警 ${todayEvents.length} 条，其中 L3 ${todayEvents.filter((event) => event.level === 'L3').length} 条；已闭环 ${closedToday} 条。`,
        `当前活跃告警 ${activeEvents.length} 条，待确认 ${input.pendingConfirmCount} 条。`,
        input.metrics.avgFirstActionMinutes !== null
          ? `平均首次处置用时 ${input.metrics.avgFirstActionMinutes} 分钟。`
          : '今日暂无可统计的首次处置用时。',
      ],
    });
    sections.push({
      heading: '重点事件',
      lines:
        activeEvents.length > 0
          ? activeEvents
              .slice(0, 4)
              .map(
                (event) =>
                  `${event.level} ${event.buildingName} ${TYPE_LABELS[event.type]}（${event.areaName}，${STATUS_LABELS[event.status]}）`,
              )
          : ['当前没有活跃告警。'],
    });
    sections.push({
      heading: '设备与在岗',
      lines: [
        `设备在线 ${onlineDevices}/${devices.length} 台${
          offlineDevices.length > 0
            ? `，离线：${offlineDevices
                .slice(0, 3)
                .map((device) => `${device.areaName} ${device.name}`)
                .join('、')}`
            : ''
        }。`,
        `值班岗位在线 ${duty.online}/${duty.total} 个；在岗提醒待处理 ${pendingReminders.length} 条。`,
      ],
    });
    sections.push({
      heading: '风险与建议',
      lines: [
        input.topEvent
          ? `优先跟进 ${input.topEvent.level} ${input.topEvent.buildingName} ${TYPE_LABELS[input.topEvent.type]}（${STATUS_LABELS[input.topEvent.status]}），确保处置节点按时完成。`
          : '当前无活跃告警，保持例行巡检。',
        input.pendingConfirmCount > 0
          ? `还有 ${input.pendingConfirmCount} 条告警待确认，建议先看现场再决定派单或标记误报。`
          : '没有待确认告警。',
        offlineDevices.length > 0
          ? `联系运维核查 ${offlineDevices.length} 台离线设备，避免漏报。`
          : '设备在线率正常。',
      ],
    });
  }

  const fullText = [
    title,
    `${user?.name ?? ''} · ${ROLE_LABELS[role]} · ${campusLabel}`,
    `生成时间：${dateLabel} ${pad(hour)}:${pad(new Date(now).getMinutes())}（${generatedAt}）`,
    '',
    ...sections.flatMap((section, index) => [
      `${index + 1}. ${section.heading}`,
      ...section.lines.map((line) => `- ${line}`),
      '',
    ]),
    '本日报由安盾 Personal Agent 根据当前演示数据自动汇总，不替代人工审核。',
  ].join('\n');

  return {
    title,
    periodTag,
    generatedAt,
    status,
    sections,
    fullText,
  };
};

export const buildMemoryFacts = (input: TodayInput): MemoryFact[] => {
  const { role, user, now, campusLabel } = input;
  const duty =
    input.dutyShifts.find((item) => item.guardName === user?.name) ??
    (role === 'patrol' ? input.dutyShifts[0] : undefined);
  const facts: MemoryFact[] = [
    {
      id: 'identity-role',
      category: '身份',
      title: '我是谁',
      value: `${user?.name ?? '当前用户'} · ${ROLE_LABELS[role]}`,
    },
    {
      id: 'identity-post',
      category: '身份',
      title: '所在校区与岗位',
      value: `${campusLabel}${user?.title ? ` · ${user.title}` : ''}`,
    },
  ];

  if (role === 'patrol') {
    if (duty) {
      facts.push({
        id: 'shift-duty',
        category: '班次',
        title: '当前班次',
        value: `${duty.post} · ${duty.shift} · ${duty.buildingName}`,
      });
    }
    if (input.member?.zone) {
      facts.push({
        id: 'zone',
        category: '负责区域',
        title: '日常巡检范围',
        value: input.member.zone,
      });
    }
  } else if (role === 'ops') {
    facts.push({
      id: 'scope-region',
      category: '负责区域',
      title: '管理范围',
      value: `${input.campuses.length} 个校区：${input.campuses
        .map((campus) => campus.shortName)
        .join('、')}`,
    });
  } else {
    facts.push({
      id: 'scope-school',
      category: '负责区域',
      title: '管理范围',
      value: `${campusLabel}校园安全与告警处置`,
    });
  }

  facts.push(
    {
      id: 'pref-style',
      category: '偏好',
      title: '回复方式',
      value: '先给结论和下一步动作，再给依据；不堆术语',
    },
    {
      id: 'pref-confirm',
      category: '偏好',
      title: '操作边界',
      value: '派单、广播、确认等写操作必须我确认后执行',
    },
    {
      id: 'routine-brief',
      category: '通知',
      title: '主动提醒节奏',
      value: '紧急事项立即提醒；常规事项进入 07:30 / 12:30 / 20:30 简报与日报',
    },
  );

  const watchValue = (() => {
    if (role === 'patrol') {
      if (input.activeReminder) {
        return `在岗提醒：${input.activeReminder.buildingName} · ${input.activeReminder.areaName}`;
      }
      if (input.topTask) return `未完成巡检：${input.topTask.title}（${input.topTask.location}）`;
      return '今日巡检已全部完成';
    }
    if (input.topEvent) {
      return `${input.topEvent.level} ${input.topEvent.buildingName} ${TYPE_LABELS[input.topEvent.type]}（${STATUS_LABELS[input.topEvent.status]}）`;
    }
    return '当前无活跃告警';
  })();
  facts.push({
    id: 'context-focus',
    category: '近期关注',
    title: '最近在盯的事',
    value: watchValue,
  });

  return facts;
};
export const buildWeeklyReport = (input: TodayInput): DailyReport => {
  const { role, user, now, campusLabel } = input;
  const weekAgo = now - 7 * 24 * 3600 * 1000;
  const inWeek = (value: string | number): boolean => {
    const t = new Date(value).getTime();
    return t >= weekAgo && t <= now;
  };
  const formatRange = new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
  });
  const rangeLabel = `${formatRange.format(new Date(weekAgo))} - ${formatRange.format(new Date(now))}`;
  const title =
    role === 'patrol'
      ? `${campusLabel}保安值守周报 · ${rangeLabel}`
      : role === 'ops'
        ? `多校区安全运营周报 · ${rangeLabel}`
        : `${campusLabel}校园安全周报 · ${rangeLabel}`;
  const periodTag =
    role === 'patrol' ? '本周值守小结' : role === 'ops' ? '跨校区周报' : '校园周报';
  const generatedAt = '每周一 07:30 自动汇总';
  const sections: DailyReport['sections'] = [];

  if (role === 'patrol') {
    const weekTasks = input.myTasks.filter((task) => inWeek(task.createdAt));
    const doneWeek = weekTasks.filter((task) => task.status === 'done').length;
    const reminders = input.guardReminders.filter((item) => inWeek(item.createdAt));
    sections.push({
      heading: '本周值守',
      lines: [
        `本周共接到 ${weekTasks.length} 项任务，已完成 ${doneWeek} 项，未完成 ${Math.max(0, weekTasks.length - doneWeek)} 项。`,
        reminders.length > 0
          ? `本周在岗提醒 ${reminders.length} 次，其中待确认 / 申诉 ${reminders.filter((item) => item.status === 'reminded' || item.status === 'appealed').length} 次。`
          : '本周没有在岗提醒。',
      ],
    });
    sections.push({
      heading: '工作亮点',
      lines: [
        doneWeek > 0
          ? `已完成 ${doneWeek} 项任务，按时完成情况已记录。`
          : '本周暂无已完成任务记录。',
        '每天的值守日报已自动汇总，可随时交给队长或下一班。',
      ],
    });
  } else if (role === 'ops') {
    const allEvents = input.allEvents.length > 0 ? input.allEvents : input.events;
    const weekEvents = allEvents.filter(
      (event) => inWeek(event.createdAt) && event.status !== 'false_alarm',
    );
    const weekClosed = weekEvents.filter(
      (event) => event.status === 'closed' || event.status === 'cleared',
    ).length;
    const campusLines = input.campuses.map((campus) => {
      const campusEvents = weekEvents.filter((event) => event.campusId === campus.id);
      const campusActive = activeOf(allEvents).filter((event) => event.campusId === campus.id);
      const campusDevices = input.allDevices.filter((device) => device.campusId === campus.id);
      const campusOffline = campusDevices.filter((device) => device.status !== 'online').length;
      return `${campus.shortName}：本周新增 ${campusEvents.length} 条，当前活跃 ${campusActive.length} 条，设备离线 ${campusOffline} 台。`;
    });
    sections.push({
      heading: '本周全域概况',
      lines: [
        `覆盖 ${input.campuses.length} 个校区，本周新增有效告警 ${weekEvents.length} 条，其中 L3 ${weekEvents.filter((event) => event.level === 'L3').length} 条，已闭环 ${weekClosed} 条。`,
        `当前仍有活跃告警 ${activeOf(allEvents).length} 条，待确认 ${input.pendingConfirmCount} 条。`,
      ],
    });
    sections.push({ heading: '各校区本周情况', lines: campusLines });
    sections.push({
      heading: '下周建议',
      lines: [
        input.topEvent
          ? `继续盯守${campusShort(input.campuses, input.topEvent.campusId)}的重点事件，直到闭环。`
          : '本周无跨校区重点事件，保持例行巡检。',
        '按校区分布优先补齐离线设备和值班薄弱时间段。',
      ],
    });
  } else {
    const weekEvents = input.events.filter(
      (event) => inWeek(event.createdAt) && event.status !== 'false_alarm',
    );
    const weekClosed = weekEvents.filter(
      (event) => event.status === 'closed' || event.status === 'cleared',
    ).length;
    const weekL3 = weekEvents.filter((event) => event.level === 'L3').length;
    const devices = input.devices;
    const offlineWeek = devices.filter((device) => device.status !== 'online').length;
    const duty = dutyOnline(input.dutyShifts);
    sections.push({
      heading: '本周安全概况',
      lines: [
        `本周有效告警 ${weekEvents.length} 条，其中 L3 ${weekL3} 条，已闭环 ${weekClosed} 条。`,
        `平均首次处置用时 ${input.metrics.avgFirstActionMinutes ?? '—'} 分钟；当前活跃告警 ${input.activeEvents.length} 条。`,
      ],
    });
    sections.push({
      heading: '本周重点与高频场景',
      lines:
        weekEvents.length > 0
          ? Array.from(
              weekEvents.reduce((map, event) => {
                const label = TYPE_LABELS[event.type];
                map.set(label, (map.get(label) ?? 0) + 1);
                return map;
              }, new Map<string, number>()),
            )
              .sort((a, b) => b[1] - a[1])
              .slice(0, 3)
              .map(([label, count]) => `${label} ${count} 条`)
          : ['本周没有新增有效告警。'],
    });
    sections.push({
      heading: '设备与在岗',
      lines: [
        `当前设备在线 ${devices.filter((device) => device.status === 'online').length}/${devices.length} 台，离线 ${offlineWeek} 台。`,
        `值班岗位在线 ${duty.online}/${duty.total} 个。`,
      ],
    });
    sections.push({
      heading: '下周建议',
      lines: [
        input.topEvent
          ? `优先跟进 ${input.topEvent.level} ${input.topEvent.buildingName} ${TYPE_LABELS[input.topEvent.type]}，确保按时闭环。`
          : '本周无活跃重点事件，保持例行巡检。',
        offlineWeek > 0
          ? `安排运维核查 ${offlineWeek} 台离线设备，减少漏报风险。`
          : '设备在线率正常，继续保持每日核对。',
      ],
    });
  }

  const fullText = [
    title,
    `${user?.name ?? ''} · ${ROLE_LABELS[role]} · ${campusLabel}`,
    `统计周期：${rangeLabel}（${generatedAt}）`,
    '',
    ...sections.flatMap((section, index) => [
      `${index + 1}. ${section.heading}`,
      ...section.lines.map((line) => `- ${line}`),
      '',
    ]),
    '本周报由安盾 Personal Agent 根据当前演示数据自动汇总，不替代人工审核。',
  ].join('\n');

  return {
    title,
    periodTag,
    generatedAt,
    status: 'auto',
    sections,
    fullText,
  };
};
