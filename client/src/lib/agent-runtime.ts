import { availableActions } from '@/store/disposal-rules';
import { DUTY_PHONE } from '@/store/demo-data';
import { STATUS_LABELS, TYPE_LABELS } from '@/store/labels';
import type {
  AppUser,
  Campus,
  DashboardMetrics,
  GuardReminder,
  PatrolMember,
  PatrolTask,
  Role,
  SecurityEvent,
} from '@/store/types';

export type AgentToolName =
  | 'get_my_context'
  | 'list_active_events'
  | 'get_event_detail'
  | 'list_my_tasks'
  | 'get_guard_status'
  | 'get_metrics'
  | 'query_knowledge'
  | 'confirm_event'
  | 'dispatch_event'
  | 'broadcast_event'
  | 'mark_false_alarm'
  | 'clear_event'
  | 'guard_respond'
  | 'accept_task'
  | 'arrive_task';

export interface AgentToolPolicy {
  name: AgentToolName;
  label: string;
  write: boolean;
  roles: Role[];
}

export const AGENT_TOOLS: Record<AgentToolName, AgentToolPolicy> = {
  get_my_context: {
    name: 'get_my_context',
    label: '读取角色上下文',
    write: false,
    roles: ['patrol', 'safety', 'ops'],
  },
  list_active_events: {
    name: 'list_active_events',
    label: '查询活跃告警',
    write: false,
    roles: ['safety', 'ops'],
  },
  get_event_detail: {
    name: 'get_event_detail',
    label: '查看事件证据',
    write: false,
    roles: ['safety', 'ops'],
  },
  list_my_tasks: {
    name: 'list_my_tasks',
    label: '查询我的任务',
    write: false,
    roles: ['patrol'],
  },
  get_guard_status: {
    name: 'get_guard_status',
    label: '查询在岗状态',
    write: false,
    roles: ['patrol'],
  },
  get_metrics: {
    name: 'get_metrics',
    label: '查询运营指标',
    write: false,
    roles: ['safety', 'ops'],
  },
  query_knowledge: {
    name: 'query_knowledge',
    label: '检索预案与规则',
    write: false,
    roles: ['patrol', 'safety', 'ops'],
  },
  confirm_event: {
    name: 'confirm_event',
    label: '确认告警',
    write: true,
    roles: ['safety'],
  },
  dispatch_event: {
    name: 'dispatch_event',
    label: '派单',
    write: true,
    roles: ['safety'],
  },
  broadcast_event: {
    name: 'broadcast_event',
    label: '播报广播',
    write: true,
    roles: ['safety'],
  },
  mark_false_alarm: {
    name: 'mark_false_alarm',
    label: '标记误报',
    write: true,
    roles: ['safety'],
  },
  clear_event: {
    name: 'clear_event',
    label: '消警',
    write: true,
    roles: ['safety'],
  },
  guard_respond: {
    name: 'guard_respond',
    label: '确认在岗',
    write: true,
    roles: ['patrol'],
  },
  accept_task: {
    name: 'accept_task',
    label: '接单',
    write: true,
    roles: ['patrol'],
  },
  arrive_task: {
    name: 'arrive_task',
    label: '到场打卡',
    write: true,
    roles: ['patrol'],
  },
};

export const isToolAllowed = (role: Role, tool: AgentToolName): boolean =>
  AGENT_TOOLS[tool].roles.includes(role);

export const getAgentToolSummary = (role: Role) => {
  const tools = Object.values(AGENT_TOOLS).filter((tool) =>
    tool.roles.includes(role),
  );
  return {
    total: tools.length,
    read: tools.filter((tool) => !tool.write).length,
    write: tools.filter((tool) => tool.write).length,
    tools,
  };
};

export type AgentPendingActionKind =
  | 'confirm_event'
  | 'confirm_dispatch'
  | 'broadcast'
  | 'mark_false_alarm'
  | 'clear_event'
  | 'guard_respond'
  | 'accept_task'
  | 'arrive_task';

export interface AgentPendingAction {
  id: string;
  kind: AgentPendingActionKind;
  tool: AgentToolName;
  title: string;
  description: string;
  confirmLabel: string;
  eventId?: string;
  taskId?: string;
  reminderId?: string;
  patrolId?: string;
  patrolName?: string;
  reason?: string;
}

export interface AgentContext {
  role: Role;
  currentUser: AppUser;
  /** 当前角色可见的事件 */
  events: SecurityEvent[];
  /** 全量事件，仅供区域安全负责人本地统计使用 */
  allEvents: SecurityEvent[];
  activeEvents: SecurityEvent[];
  pendingConfirmCount: number;
  topEvent?: SecurityEvent;
  tasks: PatrolTask[];
  myTasks: PatrolTask[];
  openTasks: PatrolTask[];
  topTask?: PatrolTask;
  patrolMembers: PatrolMember[];
  campuses: Campus[];
  metrics: DashboardMetrics;
  guardReminders: GuardReminder[];
  member?: PatrolMember;
  activeReminder?: GuardReminder;
}

export interface AgentTurnResult {
  content: string;
  sources?: string[];
  pendingAction?: AgentPendingAction;
}

export interface AgentActionHandlers {
  confirmEvent: (eventId: string) => void;
  broadcastEvent: (eventId: string) => void;
  dispatchEvent: (eventId: string, patrolId: string) => void;
  markFalseAlarm: (eventId: string, reason: string) => void;
  clearEvent: (eventId: string) => void;
  guardRespond: (reminderId: string) => void;
  acceptTask: (taskId: string) => void;
  arriveTask: (taskId: string) => void;
}

export interface AgentActionResult {
  ok: boolean;
  message: string;
  sources?: string[];
}

export type AgentAuditStatus = 'done' | 'proposed' | 'blocked' | 'cancelled';

export interface AgentAuditLog {
  id: string;
  at: string;
  userName: string;
  role: Role;
  tool: AgentToolName;
  label: string;
  status: AgentAuditStatus;
  summary: string;
}

const AUDIT_KEY = 'campus-safety-agent-audit-v1';
const AUDIT_LIMIT = 50;

export const loadAgentAuditLogs = (): AgentAuditLog[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AgentAuditLog[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const appendAgentAuditLog = (
  entry: Omit<AgentAuditLog, 'id' | 'at'> & { at?: string },
): void => {
  if (typeof window === 'undefined') return;
  try {
    const logs = loadAgentAuditLogs();
    const next: AgentAuditLog = {
      id: `AL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      at: entry.at ?? new Date().toISOString(),
      userName: entry.userName,
      role: entry.role,
      tool: entry.tool,
      label: entry.label,
      status: entry.status,
      summary: entry.summary,
    };
    window.localStorage.setItem(
      AUDIT_KEY,
      JSON.stringify([next, ...logs].slice(0, AUDIT_LIMIT)),
    );
  } catch {
    // 演示版本地存储不可用时不影响对话主流程
  }
};

const LEVEL_LABEL: Record<SecurityEvent['level'], string> = {
  L1: '蓝色 · 仅记录',
  L2: '黄色 · 待确认',
  L3: '红色 · 立即处置',
};

const LEVEL_WEIGHT: Record<SecurityEvent['level'], number> = {
  L3: 3,
  L2: 2,
  L1: 1,
};

const STATUS_WEIGHT: Record<SecurityEvent['status'], number> = {
  pending: 5,
  observing: 4,
  dispatched: 3,
  cleared: 2,
  closed: 1,
  false_alarm: 0,
};

export const sortEvents = (events: SecurityEvent[]): SecurityEvent[] =>
  [...events].sort((a, b) => {
    const level = LEVEL_WEIGHT[b.level] - LEVEL_WEIGHT[a.level];
    if (level !== 0) return level;
    const status = STATUS_WEIGHT[b.status] - STATUS_WEIGHT[a.status];
    if (status !== 0) return status;
    return b.createdAt.localeCompare(a.createdAt);
  });

export const patrolNameOf = (
  members: PatrolMember[],
  id?: string,
): string | undefined => members.find((member) => member.id === id)?.name;

export const selectNearestPatrol = (
  event: SecurityEvent,
  members: PatrolMember[],
): PatrolMember | undefined => {
  // 派单只允许落到事件所属校区且当前在线的保安，避免“就近”回退到其他校区。
  const eligible = members.filter(
    (item) => item.campusId === event.campusId && item.online,
  );
  return eligible.find((item) => item.id === event.assigneeId) ?? eligible[0];
};

const campusNameOf = (campuses: Campus[], campusId: string): string =>
  campuses.find((item) => item.id === campusId)?.name ?? campusId;

const campusShortNameOf = (campuses: Campus[], campusId: string): string =>
  campuses.find((item) => item.id === campusId)?.shortName ?? '';

const newActionId = (): string =>
  `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

type RespondInput = {
  content: string;
  sources?: string[];
  tool: AgentToolName;
  summary: string;
  status?: AgentAuditStatus;
  pendingAction?: AgentPendingAction;
};

const makeRespond =
  (ctx: AgentContext) =>
  ({
    content,
    sources,
    tool,
    summary,
    status = 'done',
    pendingAction,
  }: RespondInput): AgentTurnResult => {
    appendAgentAuditLog({
      userName: ctx.currentUser.name,
      role: ctx.role,
      tool,
      label: AGENT_TOOLS[tool].label,
      status,
      summary,
    });
    return { content, sources, pendingAction };
  };

const isBlockedWriteIntent = (q: string): AgentToolName | null => {
  if (/派单|派最近|派.*保安|调度/.test(q)) return 'dispatch_event';
  if (/广播|疏散词/.test(q)) return 'broadcast_event';
  if (/消警|归档/.test(q)) return 'clear_event';
  if (/确认告警|确认这条|标记误报|是误报/.test(q)) return 'confirm_event';
  return null;
};

export const runAgentTurn = (
  question: string,
  ctx: AgentContext,
): AgentTurnResult => {
  const q = question.replace(/\s/g, '');
  const respond = makeRespond(ctx);
  const {
    role,
    currentUser,
    events,
    allEvents,
    activeEvents,
    pendingConfirmCount,
    topEvent,
    myTasks,
    openTasks,
    topTask,
    patrolMembers,
    campuses,
    metrics,
    activeReminder,
  } = ctx;

  // 权限闸门：角色无权执行的写操作直接拦截，不让模型或规则“越权代办”
  const blockedTool = isBlockedWriteIntent(q);
  if (blockedTool && !isToolAllowed(role, blockedTool)) {
    const roleText =
      role === 'ops'
        ? '区域安全负责人只读查看与问数，不能直接确认、派单或消警'
        : '保安只能处理自己的任务和在岗提醒，不能确认告警、派单或播报广播';
    return respond({
      content: `${roleText}。你可以继续问我当前告警、任务或现场情况。`,
      sources: ['角色权限矩阵'],
      tool: blockedTool,
      summary: `已拦截越权请求：${blockedTool}`,
      status: 'blocked',
    });
  }

  // 主动式 Personal Agent：日报 / 简报查询（与 Today 页自动生成的日报口径一致）
  if (/日报|早报|晚报|今日简报|今天.*(简报|摘要|复盘|汇总)/.test(q)) {
    if (role === 'patrol') {
      const done = myTasks.filter((item) => item.status === 'done').length;
      const next = activeReminder
        ? `在岗提醒：${activeReminder.buildingName} · ${activeReminder.areaName}（待确认）`
        : openTasks[0]
          ? `优先事项：${openTasks[0].title}（${openTasks[0].location}）`
          : '当前无遗留任务';
      return respond({
        content: `今日值守日报草稿（已自动汇总）：\n· 巡检任务 ${myTasks.length} 项：已完成 ${done} 项，未完成 ${openTasks.length} 项。\n· 设备在线 ${metrics.onlineDeviceCount}/${metrics.totalDeviceCount} 台。\n· ${next}。\n完整版在「今天 → 今日日报」，可以直接复制。`,
        sources: ['任务与设备数据', '今日日报草稿'],
        tool: 'get_metrics',
        summary: '生成保安值守日报',
      });
    }
    if (role === 'ops') {
      return respond({
        content: `多校区安全运营日报草稿（已自动汇总）：\n· 覆盖 ${campuses.length} 个校区，当前活跃告警 ${activeEvents.length} 条，其中待确认 ${pendingConfirmCount} 条。\n· 设备在线 ${metrics.onlineDeviceCount}/${metrics.totalDeviceCount} 台。\n· ${topEvent ? `重点关注：${topEvent.buildingName} ${TYPE_LABELS[topEvent.type]}（${topEvent.level}·${STATUS_LABELS[topEvent.status]}）。` : '当前无重点关注事件。'}\n完整版在「今天 → 今日日报」，可以直接复制。`,
        sources: ['全域事件数据', '今日日报草稿'],
        tool: 'get_metrics',
        summary: '生成多校区运营日报',
      });
    }
    return respond({
      content: `校园安全日报草稿（已自动汇总）：\n· 今日有效告警 ${metrics.todayCount} 条，其中 L3 ${metrics.l3Today} 条；已闭环 ${metrics.closedCount} 条。\n· 当前活跃告警 ${activeEvents.length} 条，待确认 ${pendingConfirmCount} 条。\n· 设备在线 ${metrics.onlineDeviceCount}/${metrics.totalDeviceCount} 台。\n· ${topEvent ? `优先关注：${topEvent.buildingName} ${TYPE_LABELS[topEvent.type]}（${topEvent.level}·${STATUS_LABELS[topEvent.status]}）。` : '当前无活跃告警。'}\n完整版在「今天 → 今日日报」，可以直接复制。`,
      sources: ['今日指标', '今日日报草稿'],
      tool: 'get_metrics',
      summary: '生成校园安全日报',
    });
  }

  if (role === 'patrol') {
    if (/我在岗|确认在岗/.test(q)) {
      if (!activeReminder) {
        return respond({
          content: '当前没有待确认的在岗提醒。',
          sources: ['在岗提醒数据'],
          tool: 'get_guard_status',
          summary: '查询在岗提醒：无待确认',
        });
      }
      return respond({
        content: `准备确认在岗：${activeReminder.buildingName} · ${activeReminder.areaName}。确认后会关闭这条提醒，不计考核。`,
        sources: ['在岗提醒数据'],
        tool: 'guard_respond',
        summary: `待确认：确认在岗 ${activeReminder.buildingName}`,
        status: 'proposed',
        pendingAction: {
          id: newActionId(),
          kind: 'guard_respond',
          tool: 'guard_respond',
          title: '确认在岗',
          description: `${activeReminder.buildingName} · ${activeReminder.areaName}`,
          confirmLabel: '确认我在岗',
          reminderId: activeReminder.id,
        },
      });
    }

    if (/到了|到场/.test(q)) {
      const task =
        myTasks.find((item) => item.status === 'accepted') ??
        myTasks.find((item) => item.status === 'pending');
      if (!task) {
        return respond({
          content: '你现在没有待处理任务，不需要报到场。',
          sources: ['任务数据'],
          tool: 'list_my_tasks',
          summary: '查询任务：无待处理任务',
        });
      }
      if (task.status === 'pending') {
        return respond({
          content: `任务「${task.title}」还没开始，请先接单，确认后再点「我到了」。`,
          sources: ['任务数据'],
          tool: 'list_my_tasks',
          summary: '到场打卡前置校验：任务未接单',
        });
      }
      return respond({
        content: `准备记录到场：${task.title}。确认后会写入到场时间，值班室同步可见。`,
        sources: ['任务数据'],
        tool: 'arrive_task',
        summary: `待确认：到场打卡 ${task.title}`,
        status: 'proposed',
        pendingAction: {
          id: newActionId(),
          kind: 'arrive_task',
          tool: 'arrive_task',
          title: '到场打卡',
          description: task.title,
          confirmLabel: '确认到场',
          taskId: task.id,
        },
      });
    }

    if (/开始处理|接单/.test(q)) {
      if (!topTask) {
        return respond({
          content: '现在没有待处理任务。',
          sources: ['任务数据'],
          tool: 'list_my_tasks',
          summary: '查询任务：无待处理任务',
        });
      }
      if (topTask.status !== 'pending') {
        return respond({
          content: `任务「${topTask.title}」已经在处理中。`,
          sources: ['任务数据'],
          tool: 'list_my_tasks',
          summary: '查询任务：已在处理中',
        });
      }
      return respond({
        content: `准备接单：${topTask.title}。确认后我会记录接单时间，并提示你到场打卡。`,
        sources: ['任务数据'],
        tool: 'accept_task',
        summary: `待确认：接单 ${topTask.title}`,
        status: 'proposed',
        pendingAction: {
          id: newActionId(),
          kind: 'accept_task',
          tool: 'accept_task',
          title: '接单',
          description: topTask.title,
          confirmLabel: '确认接单',
          taskId: topTask.id,
        },
      });
    }

    if (/任务|还有|待办/.test(q)) {
      if (myTasks.length === 0) {
        return respond({
          content: '今天没有任务。',
          sources: ['任务数据'],
          tool: 'list_my_tasks',
          summary: '查询我的任务：0 条',
        });
      }
      const pending = myTasks.filter((item) => item.status === 'pending').length;
      const active = myTasks.filter(
        (item) => item.status === 'accepted' || item.status === 'arrived',
      ).length;
      return respond({
        content: `你今天一共 ${myTasks.length} 个任务：待处理 ${pending} 个，进行中 ${active} 个，已完成 ${
          myTasks.length - pending - active
        } 个。最优先的是「${topTask?.title ?? '已完成任务'}」。`,
        sources: ['任务数据'],
        tool: 'list_my_tasks',
        summary: `查询我的任务：${myTasks.length} 条`,
      });
    }

    if (/异议|申诉/.test(q)) {
      return respond({
        content: activeReminder
          ? `你当前有一条在岗提醒：${activeReminder.buildingName} · ${activeReminder.areaName}。如果当时确实在岗，点任务页或提醒卡里的「申请异议」，填写原因后提交；超时未申诉才会往上报。`
          : '当前没有待确认的在岗提醒，不需要申请异议。',
        sources: ['在岗提醒数据', '在岗规则'],
        tool: 'get_guard_status',
        summary: '查询在岗异议流程',
      });
    }

    if (/上报|现场|拍照|回传/.test(q)) {
      return respond({
        content:
          '打开任务卡，点「拍照回传」或填写现场说明；也可以按住话筒说，系统会转成文字。处理完点「确认做完」，值班室会同步看到。',
        sources: ['预案：现场回传流程'],
        tool: 'query_knowledge',
        summary: '检索现场回传流程',
      });
    }

    if (/电话|值班室|联系/.test(q)) {
      return respond({
        content: `值班室电话：${DUTY_PHONE}。紧急情况先点任务卡里的「一键拨打值班室」，同时注意自身安全。`,
        sources: ['值班室通讯录'],
        tool: 'query_knowledge',
        summary: '检索值班室电话',
      });
    }

    return respond({
      content: activeReminder
        ? `你有一条在岗提醒：${activeReminder.buildingName} · ${activeReminder.areaName}。先点「我在岗」或「申请异议」。`
        : openTasks.length > 0
          ? `你现在最优先的是「${topTask?.title ?? '现场任务'}」。可以对我说「开始处理」「我到了」「现场情况怎么上报」。`
          : '现在没有待办。你可以问我「我有哪些任务」或「现场情况怎么上报」。',
      sources: ['任务与在岗数据'],
      tool: 'get_my_context',
      summary: '读取保安当前上下文',
    });
  }

  if (role === 'ops') {
    if (/哪个校区|风险最高|哪所学校/.test(q)) {
      const byCampus = new Map<string, SecurityEvent[]>();
      activeEvents.forEach((event) => {
        const list = byCampus.get(event.campusId) ?? [];
        list.push(event);
        byCampus.set(event.campusId, list);
      });
      const ranked = [...byCampus.entries()].sort((a, b) => {
        const l3 =
          b[1].filter((event) => event.level === 'L3').length -
          a[1].filter((event) => event.level === 'L3').length;
        return l3 !== 0 ? l3 : b[1].length - a[1].length;
      });
      if (ranked.length === 0) {
        return respond({
          content: '目前所有校区都没有活跃告警。',
          sources: ['全域事件数据'],
          tool: 'list_active_events',
          summary: '查询校区风险：无活跃告警',
        });
      }
      const [campusId, campusEvents] = ranked[0];
      const name = campusNameOf(campuses, campusId);
      const l3 = campusEvents.filter((event) => event.level === 'L3').length;
      return respond({
        content: `当前风险最高的是 ${name}：${campusEvents.length} 条活跃告警，其中 L3 ${l3} 条。最优先的是「${TYPE_LABELS[campusEvents[0].type]}」事件。`,
        sources: [`全域事件数据 · ${activeEvents.length} 条活跃告警`],
        tool: 'list_active_events',
        summary: `查询校区风险：${name}`,
      });
    }

    if (/误报/.test(q)) {
      const today = allEvents.filter((event) => {
        const d = new Date(event.createdAt);
        const n = new Date();
        return (
          d.getFullYear() === n.getFullYear() &&
          d.getMonth() === n.getMonth() &&
          d.getDate() === n.getDate()
        );
      });
      const falseCount = today.filter((event) => event.status === 'false_alarm').length;
      const rate = today.length > 0 ? Math.round((falseCount / today.length) * 100) : 0;
      return respond({
        content: `今天范围内共记录 ${today.length} 条事件，误报 ${falseCount} 条，当前误报占比 ${rate}%。要逐条看原因，可以去告警中心筛选。`,
        sources: [`今日事件数据 · ${today.length} 条`],
        tool: 'get_metrics',
        summary: `查询误报：${falseCount}/${today.length}`,
      });
    }

    if (/待确认|还有|告警/.test(q)) {
      if (activeEvents.length === 0) {
        return respond({
          content: '当前没有活跃告警。',
          sources: ['全域事件数据'],
          tool: 'list_active_events',
          summary: '查询活跃告警：0 条',
        });
      }
      const lines = activeEvents
        .slice(0, 4)
        .map(
          (event) =>
            `· ${campusShortNameOf(campuses, event.campusId)} ${event.buildingName} ${TYPE_LABELS[event.type]}（${STATUS_LABELS[event.status]}）`,
        );
      return respond({
        content: `当前共有 ${activeEvents.length} 条活跃告警，其中待确认 ${pendingConfirmCount} 条：\n${lines.join('\n')}`,
        sources: ['全域事件数据'],
        tool: 'list_active_events',
        summary: `查询活跃告警：${activeEvents.length} 条`,
      });
    }

    if (/简报|周报|安全报告|复盘/.test(q)) {
      return respond({
        content: `今日摘要：活跃告警 ${activeEvents.length} 条，待确认 ${pendingConfirmCount} 条；在线设备 ${metrics.onlineDeviceCount}/${metrics.totalDeviceCount} 台。复杂多校区对比和导出建议在电脑端看板完成。`,
        sources: ['区域运营指标 · 本地演示数据'],
        tool: 'get_metrics',
        summary: '生成今日摘要',
      });
    }

    return respond({
      content: `当前全域有 ${activeEvents.length} 条活跃告警，其中 L3 ${activeEvents.filter((event) => event.level === 'L3').length} 条。你可以问我「今天哪个校区风险最高」或「今天误报情况怎么样」。`,
      sources: ['全域事件数据'],
      tool: 'get_my_context',
      summary: '读取区域安全负责人上下文',
    });
  }

  // safety
  if (/派|调度/.test(q) && /最近|保安|现场|派单|去现场/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有活跃告警，不需要派单。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '查询活跃告警：无',
      });
    }
    if (topEvent.assigneeId) {
      return respond({
        content: `这条告警已经派给 ${patrolNameOf(patrolMembers, topEvent.assigneeId) ?? '值班保安'} 了，不用重复派单。要跟踪进度可以点「看现场」。`,
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '派单校验：已派单',
      });
    }
    const target = selectNearestPatrol(topEvent, patrolMembers);
    if (!target) {
      return respond({
        content: '当前没有在线保安，建议切到「校园地图」查看值班状态。',
        sources: ['在线保安列表'],
        tool: 'get_event_detail',
        summary: '派单校验：无在线保安',
      });
    }
    return respond({
      content: `准备确认并派给 ${target.name}（${target.zone}，在线）。点下方按钮确认后才会下发任务，我不会自动派单。`,
      sources: [`事件 ${topEvent.id}`, '在线保安列表'],
      tool: 'dispatch_event',
      summary: `待确认：确认并派给 ${target.name}`,
      status: 'proposed',
      pendingAction: {
        id: newActionId(),
        kind: 'confirm_dispatch',
        tool: 'dispatch_event',
        title: '确认并派单',
        description: `${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]} → ${target.name}（${target.zone}）`,
        confirmLabel: '确认派单',
        eventId: topEvent.id,
        patrolId: target.id,
        patrolName: target.name,
      },
    });
  }

  if (/广播|疏散词/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有需要广播的事件。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '广播校验：无活跃事件',
      });
    }
    if (topEvent.broadcastSent) {
      return respond({
        content: '这条事件的广播已经播过了，不需要重复触发。',
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '广播校验：已播报',
      });
    }
    if (topEvent.status !== 'dispatched') {
      return respond({
        content: `这条告警当前是「${STATUS_LABELS[topEvent.status]}」，还没进入处置中。按处置规则先确认事件，再播报广播。`,
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '广播校验：事件尚未确认',
      });
    }
    if (!topEvent.broadcastText) {
      return respond({
        content: '这条事件没有预置广播词，建议先到现场核实。',
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '广播校验：无预置广播词',
      });
    }
    return respond({
      content: `准备播报预置疏散广播：\n“${topEvent.broadcastText}”\n点下方按钮确认后才会播报，我不会自动触发。`,
      sources: [`事件 ${topEvent.id} · 预置广播词`],
      tool: 'broadcast_event',
      summary: '待确认：播报预置疏散广播',
      status: 'proposed',
      pendingAction: {
        id: newActionId(),
        kind: 'broadcast',
        tool: 'broadcast_event',
        title: '播报疏散广播',
        description: `${topEvent.buildingName} · ${topEvent.areaName}`,
        confirmLabel: '确认播报',
        eventId: topEvent.id,
      },
    });
  }

  if (/标记误报|是误报|判为误报/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有活跃告警，不需要标记误报。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '标记误报校验：无活跃事件',
      });
    }
    return respond({
      content: `准备把「${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}」标记为误报。点下方按钮确认后才会写入，原因会记录为「现场核实为误报」。`,
      sources: [`事件 ${topEvent.id}`],
      tool: 'mark_false_alarm',
      summary: '待确认：标记误报',
      status: 'proposed',
      pendingAction: {
        id: newActionId(),
        kind: 'mark_false_alarm',
        tool: 'mark_false_alarm',
        title: '标记误报',
        description: `${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}`,
        confirmLabel: '确认标记误报',
        eventId: topEvent.id,
        reason: '现场核实为误报（个人助手发起）',
      },
    });
  }

  if (/确认告警|确认这条|确认为真/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有活跃告警，不需要确认。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '确认告警校验：无活跃事件',
      });
    }
    if (topEvent.status !== 'pending' && topEvent.status !== 'observing') {
      return respond({
        content: `这条告警当前状态是「${STATUS_LABELS[topEvent.status]}」，不需要重复确认。`,
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '确认告警校验：已确认',
      });
    }
    return respond({
      content: `准备确认「${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}」为真实事件。点下方按钮确认后才会进入处置流程。`,
      sources: [`事件 ${topEvent.id}`],
      tool: 'confirm_event',
      summary: '待确认：确认告警为真实事件',
      status: 'proposed',
      pendingAction: {
        id: newActionId(),
        kind: 'confirm_event',
        tool: 'confirm_event',
        title: '确认告警',
        description: `${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}`,
        confirmLabel: '确认告警',
        eventId: topEvent.id,
      },
    });
  }

  if (/消警|归档/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有活跃告警，不需要消警。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '消警校验：无活跃事件',
      });
    }
    if (topEvent.status !== 'dispatched') {
      return respond({
        content: `这条告警当前是「${STATUS_LABELS[topEvent.status]}」，还不能直接消警。请先确认事件并完成现场处置。`,
        sources: [`事件 ${topEvent.id}`],
        tool: 'get_event_detail',
        summary: '消警校验：事件尚未确认或处置',
      });
    }
    return respond({
      content: `准备对「${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}」执行消警归档。点下方按钮确认后才会写入。`,
      sources: [`事件 ${topEvent.id}`],
      tool: 'clear_event',
      summary: '待确认：消警归档',
      status: 'proposed',
      pendingAction: {
        id: newActionId(),
        kind: 'clear_event',
        tool: 'clear_event',
        title: '消警归档',
        description: `${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]}`,
        confirmLabel: '确认消警',
        eventId: topEvent.id,
      },
    });
  }

  if (/为什么|判|依据|等级/.test(q)) {
    if (!topEvent) {
      return respond({
        content: '现在没有活跃告警，暂时没有需要解释的等级判定。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '等级解释：无活跃事件',
      });
    }
    const basis = topEvent.vlm?.basis?.slice(0, 3).join('；') ?? topEvent.triggerReason;
    return respond({
      content: `这条告警判定为 ${topEvent.level}（${LEVEL_LABEL[topEvent.level]}）。\n触发原因：${topEvent.triggerReason}\nAI 复核：${topEvent.vlm?.conclusion ?? '暂无'}（置信度 ${Math.round(topEvent.confidence * 100)}%）\n依据：${basis}`,
      sources: [
        `事件 ${topEvent.id}`,
        '触发原因',
        'VLM 复核',
        '分级规则',
      ],
      tool: 'get_event_detail',
      summary: `解释 ${topEvent.level} 判定依据`,
    });
  }

  if (/待处理|还有|告警|今天/.test(q)) {
    if (activeEvents.length === 0) {
      return respond({
        content: '今天当前没有活跃告警。',
        sources: ['活跃告警数据'],
        tool: 'list_active_events',
        summary: '查询活跃告警：0 条',
      });
    }
    const lines = activeEvents
      .slice(0, 4)
      .map(
        (event) =>
          `· ${event.buildingName} ${TYPE_LABELS[event.type]}（${event.level}·${STATUS_LABELS[event.status]}）`,
      );
    return respond({
      content: `本校当前有 ${activeEvents.length} 条活跃告警，其中待确认 ${pendingConfirmCount} 条：\n${lines.join('\n')}`,
      sources: ['活跃告警数据'],
      tool: 'list_active_events',
      summary: `查询活跃告警：${activeEvents.length} 条`,
    });
  }

  if (/报告|复盘/.test(q)) {
    return respond({
      content: `我可以帮你整理事件复盘：当前活跃 ${activeEvents.length} 条、待确认 ${pendingConfirmCount} 条；今天记录事件 ${metrics.todayCount} 条，L3 事件 ${metrics.l3Today} 条。需要正式报告可以点「看现场」后就地生成。`,
      sources: ['今日指标 · 本地演示数据'],
      tool: 'get_metrics',
      summary: '生成事件复盘摘要',
    });
  }

  return respond({
    content: `当前最优先：${
      topEvent
        ? `${topEvent.buildingName} ${topEvent.level} ${TYPE_LABELS[topEvent.type]}事件`
        : '当前没有活跃告警'
    }。你可以直接说「为什么判为 L3」「派最近的保安去现场」「播报疏散广播」。`,
    sources: ['当前角色上下文'],
    tool: 'get_my_context',
    summary: '读取学校安全负责人当前上下文',
  });
};

export const executeAgentPendingAction = (
  action: AgentPendingAction,
  ctx: AgentContext,
  handlers: AgentActionHandlers,
): AgentActionResult => {
  const block = (message: string): AgentActionResult => {
    appendAgentAuditLog({
      userName: ctx.currentUser.name,
      role: ctx.role,
      tool: action.tool,
      label: AGENT_TOOLS[action.tool].label,
      status: 'blocked',
      summary: `执行前拦截：${message}`,
    });
    return { ok: false, message };
  };

  if (!isToolAllowed(ctx.role, action.tool)) {
    return block('当前角色无权执行这个动作。');
  }

  const logDone = (summary: string, sources?: string[]): AgentActionResult => {
    appendAgentAuditLog({
      userName: ctx.currentUser.name,
      role: ctx.role,
      tool: action.tool,
      label: AGENT_TOOLS[action.tool].label,
      status: 'done',
      summary,
    });
    return { ok: true, message: summary, sources };
  };

  // 写操作执行前再次读取最新状态；待确认卡停留期间业务状态可能已经变化。
  const visibleEvent = (eventId?: string): SecurityEvent | undefined =>
    eventId ? ctx.events.find((item) => item.id === eventId) : undefined;
  const ownTask = (taskId?: string): PatrolTask | undefined =>
    taskId
      ? ctx.tasks.find(
          (item) =>
            item.id === taskId &&
            (ctx.role !== 'patrol' || item.patrolId === ctx.member?.id),
        )
      : undefined;

  switch (action.kind) {
    case 'confirm_dispatch': {
      if (!action.eventId || !action.patrolId) {
        return block('缺少事件或保安信息，无法派单。');
      }
      const event = visibleEvent(action.eventId);
      if (!event) return block('事件不存在或当前角色不可见，不能派单。');
      const rules = availableActions(event);
      if (!rules.confirm && !rules.dispatch) {
        return block(`事件当前为「${STATUS_LABELS[event.status]}」，不能再次派单。`);
      }

      const target = ctx.patrolMembers.find(
        (item) => item.id === action.patrolId,
      );
      if (!target) return block('目标保安不存在，请重新选择。');
      if (target.campusId !== event.campusId) {
        return block('只能派给事件所属校区的保安，不能跨校区派单。');
      }
      if (!target.online) {
        return block(`${target.name} 当前离线，请选择在线保安。`);
      }
      if (
        ctx.tasks.some(
          (task) =>
            task.eventId === event.id && task.patrolId === target.id,
        )
      ) {
        return block(`这条事件已经派给 ${target.name}，无需重复派单。`);
      }

      if (rules.confirm) handlers.confirmEvent(event.id);
      handlers.dispatchEvent(event.id, target.id);
      return logDone(`已确认并派给 ${target.name}`, [`事件 ${event.id}`]);
    }
    case 'confirm_event': {
      if (!action.eventId) return block('缺少事件信息。');
      const event = visibleEvent(action.eventId);
      if (!event) return block('事件不存在或当前角色不可见，不能确认。');
      if (!availableActions(event).confirm) {
        return block(`事件当前为「${STATUS_LABELS[event.status]}」，不需要重复确认。`);
      }
      handlers.confirmEvent(event.id);
      return logDone(`已确认告警 ${action.description}`, [`事件 ${event.id}`]);
    }
    case 'broadcast': {
      if (!action.eventId) return block('缺少事件信息。');
      const event = visibleEvent(action.eventId);
      if (!event) return block('事件不存在或当前角色不可见，不能播报。');
      if (event.broadcastSent) return block('这条事件已经播报过，不能重复触发。');
      if (!availableActions(event).broadcast) {
        return block(
          event.status === 'pending' || event.status === 'observing'
            ? '事件还没有确认，请先确认事件再播报广播。'
            : `事件当前为「${STATUS_LABELS[event.status]}」，不能播报。`,
        );
      }
      handlers.broadcastEvent(event.id);
      return logDone(`已播报预置疏散广播：${action.description}`, [
        `事件 ${event.id}`,
      ]);
    }
    case 'mark_false_alarm': {
      if (!action.eventId) return block('缺少事件信息。');
      const event = visibleEvent(action.eventId);
      if (!event) return block('事件不存在或当前角色不可见，不能标记误报。');
      if (!availableActions(event).falseAlarm) {
        return block(`事件当前为「${STATUS_LABELS[event.status]}」，不能再标记误报。`);
      }
      handlers.markFalseAlarm(
        event.id,
        action.reason ?? '现场核实为误报（个人助手发起）',
      );
      return logDone(`已标记误报：${action.description}`, [`事件 ${event.id}`]);
    }
    case 'clear_event': {
      if (!action.eventId) return block('缺少事件信息。');
      const event = visibleEvent(action.eventId);
      if (!event) return block('事件不存在或当前角色不可见，不能消警。');
      if (!availableActions(event).clear) {
        return block(
          event.status === 'pending' || event.status === 'observing'
            ? '事件还没有确认，不能直接消警。'
            : `事件当前为「${STATUS_LABELS[event.status]}」，不能消警。`,
        );
      }
      handlers.clearEvent(event.id);
      return logDone(`已消警归档：${action.description}`, [`事件 ${event.id}`]);
    }
    case 'guard_respond': {
      if (!action.reminderId) return block('缺少在岗提醒信息。');
      const reminder = ctx.guardReminders.find(
        (item) => item.id === action.reminderId,
      );
      if (!reminder) return block('在岗提醒不存在，不能应答。');
      if (ctx.role !== 'patrol' || reminder.guardName !== ctx.member?.name) {
        return block('只能由被提醒的当班保安本人确认在岗。');
      }
      if (reminder.status !== 'reminded') {
        return block(`这条提醒当前为「${reminder.status}」，不需要重复确认在岗。`);
      }
      handlers.guardRespond(reminder.id);
      return logDone(`已确认在岗：${action.description}`, ['在岗提醒数据']);
    }
    case 'accept_task': {
      if (!action.taskId) return block('缺少任务信息。');
      const task = ownTask(action.taskId);
      if (!task) return block('任务不存在，或不属于当前保安。');
      if (task.status !== 'pending') {
        return block('这条任务已经接单，无需重复操作。');
      }
      handlers.acceptTask(task.id);
      return logDone(`已接单：${action.description}`, ['任务数据']);
    }
    case 'arrive_task': {
      if (!action.taskId) return block('缺少任务信息。');
      const task = ownTask(action.taskId);
      if (!task) return block('任务不存在，或不属于当前保安。');
      if (task.status === 'pending') return block('请先接单，再记录到场。');
      if (task.status !== 'accepted') {
        return block(
          task.status === 'arrived'
            ? '这条任务已经记录过到场，无需重复操作。'
            : '任务已经完成，不能再记录到场。',
        );
      }
      handlers.arriveTask(task.id);
      return logDone(`已记录到场：${action.description}`, ['任务数据']);
    }
    default:
      return block('暂不支持这个动作。');
  }
};

export const cancelAgentPendingAction = (
  action: AgentPendingAction,
  ctx: AgentContext,
): void => {
  appendAgentAuditLog({
    userName: ctx.currentUser.name,
    role: ctx.role,
    tool: action.tool,
    label: AGENT_TOOLS[action.tool].label,
    status: 'cancelled',
    summary: `用户取消：${action.title}`,
  });
};