import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowRightLeft,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock3,
  Copy,
  FileText,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Monitor,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  UserRound,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';

import { LevelBadge } from '@/components/security/badges';
import { EmptyState } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Input } from '@/components/ui/input';
import { useNow } from '@/hooks/use-now';
import {
  AGENT_TOOLS,
  appendAgentAuditLog,
  cancelAgentPendingAction,
  executeAgentPendingAction,
  loadAgentAuditLogs,
  patrolNameOf,
  runAgentTurn,
  selectNearestPatrol,
  sortEvents,
  type AgentAuditLog,
  type AgentAuditStatus,
  type AgentContext,
  type AgentPendingAction,
} from '@/lib/agent-runtime';
import {
  buildDailyReport,
  buildTodayBrief,
  buildWeeklyReport,
  type DailyReport,
  type TodayInput,
} from '@/lib/today-agent';
import { cn } from '@/lib/utils';
import { ROLE_HOME } from '@/lib/role-access';
import { useViewMode } from '@/lib/view-mode';
import { useAppStore } from '@/store/app-store';
import { DUTY_PHONE } from '@/store/demo-data';
import {
  ROLE_LABELS,
  STATUS_LABELS,
  TYPE_LABELS,
  TYPE_PLAIN,
} from '@/store/labels';
import type { EventStatus, PatrolTask } from '@/store/types';

const ACTIVE_STATUSES: EventStatus[] = ['pending', 'observing', 'dispatched'];
const THREAD_KEY = 'campus-safety-agent-thread-v1';

import { ALL_TABS, bottomTabIdsFor, bottomTabsFor, type AgentTab } from '@/lib/agent-tabs';

export { bottomTabsFor };

interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  pendingAction?: AgentPendingAction;
}

const pad = (value: number): string => String(value).padStart(2, '0');

const clockOf = (value: string | number): string => {
  const d = new Date(value);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatElapsed = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  if (total < 60) return `${total} 秒`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  return `${hours} 小时 ${minutes % 60} 分钟`;
};

const greetingOf = (hour: number): string => {
  if (hour < 5) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
};

const loadThread = (userId: string): AgentMessage[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(THREAD_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, AgentMessage[]>) : {};
    // 旧确认卡不随刷新恢复：确认动作只在生成它的那次会话里有效
    return Array.isArray(all[userId])
      ? all[userId].map(({ pendingAction: _stale, ...rest }) => rest)
      : [];
  } catch {
    return [];
  }
};

const saveThread = (userId: string, messages: AgentMessage[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(THREAD_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, AgentMessage[]>) : {};
    all[userId] = messages
      .slice(-30)
      .map(({ pendingAction: _stale, ...rest }) => rest);
    window.localStorage.setItem(THREAD_KEY, JSON.stringify(all));
  } catch {
    // 本地存储不可用时只保留当前会话
  }
};

const copyText = async (text: string, successMessage: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
  } catch {
    toast.info('当前浏览器未授权复制，可长按正文手动复制');
  }
};

const toneText: Record<string, string> = {
  default: 'text-foreground',
  ok: 'text-status-online',
  warn: 'text-status-l2',
  danger: 'text-status-l3',
};

const watchDot: Record<string, string> = {
  ok: 'bg-status-online',
  watch: 'bg-status-l2',
  alert: 'bg-status-l3',
};

const watchLabel: Record<string, string> = {
  ok: '正常',
  watch: '关注',
  alert: '待处理',
};

const ReportPreviewCard: React.FC<{
  report: DailyReport;
  tag: string;
  onOpen: () => void;
  onCopy: () => void;
  onSave?: () => void;
}> = ({ report, tag, onOpen, onCopy, onSave }) => (
  <div className="rounded-lg border border-border bg-card p-4">
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <FileText className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[15px] font-semibold leading-snug">{report.title}</p>
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
              'bg-status-l2/10 text-status-l2',
            )}
          >
            {tag}
          </span>
        </div>
        <p className="mt-1 text-[12px] text-muted-foreground">
          {report.periodTag} · {report.generatedAt}
        </p>
      </div>
    </div>
    <div className="mt-3 space-y-1.5 rounded-lg bg-muted p-3">
      {report.sections.slice(0, 2).map((section) => (
        <p key={section.heading} className="truncate text-[12px] leading-relaxed text-foreground">
          <span className="font-medium">{section.heading}：</span>
          {section.lines[0]}
        </p>
      ))}
    </div>
    <div className="mt-3 flex gap-2">
      <Button className="h-11 flex-1 rounded-md text-[15px]" onClick={onOpen}>
        <FileText className="size-4" /> 看全文
      </Button>
      <Button
        variant="outline"
        className="h-11 rounded-md px-3"
        aria-label={`复制${report.periodTag}`}
        onClick={onCopy}
      >
        <Copy className="size-4" />
      </Button>
    </div>
    {onSave ? (
      <Button variant="outline" className="mt-2 h-11 w-full text-[15px]" onClick={onSave}>
        <ClipboardList className="size-4" /> 存入安全报告
      </Button>
    ) : null}
  </div>
);

const MobileAgentPage: React.FC = () => {
  const navigate = useNavigate();
  const now = useNow(1000);
  const { setMode } = useViewMode();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEmbedded =
    typeof window !== 'undefined' && window.self !== window.top;
  const {
    currentUser,
    visibleEvents,
    state,
    campuses,
    patrolMembers,
    metrics,
    users,
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    markFalseAlarm,
    clearEvent,
    acceptTask,
    arriveTask,
    guardRespond,
    switchUser,
    logout,
    setActiveCampus,
    createReport,
  } = useAppStore();

  const role = currentUser?.role ?? 'safety';
  const isPatrol = role === 'patrol';
  const isOps = role === 'ops';
  const isSafety = role === 'safety';

  const bottomTabIds = bottomTabIdsFor(role);
  const allowedTabIds: AgentTab[] = isPatrol ? bottomTabIds : [...bottomTabIds, 'chat'];

  const rawTab = searchParams.get('tab') as AgentTab | null;
  const tab: AgentTab =
    rawTab && allowedTabIds.includes(rawTab) ? rawTab : 'today';
  const setTab = (next: AgentTab) => {
    setSearchParams(next === 'today' ? {} : { tab: next }, { replace: true });
  };

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [threadUserId, setThreadUserId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [reportKind, setReportKind] = useState<'daily' | 'weekly' | null>(null);
  const [auditLogs, setAuditLogs] = useState<AgentAuditLog[]>([]);
  const scrollRef = useRef<HTMLElement | null>(null);
  const seqRef = useRef(0);

  const campusOf = (campusId: string) => campuses.find((item) => item.id === campusId);

  const activeEvents = useMemo(
    () =>
      sortEvents(
        // 区域安全负责人看全域；其他角色只看当前校区范围
        (isOps ? state.events : visibleEvents).filter((event) =>
          ACTIVE_STATUSES.includes(event.status),
        ),
      ),
    [isOps, state.events, visibleEvents],
  );
  const pendingConfirmCount = activeEvents.filter(
    (event) => event.status === 'pending' || event.status === 'observing',
  ).length;
  const topEvent = activeEvents[0];

  const member = useMemo(() => {
    if (!isPatrol) return undefined;
    // 保安身份只认账号绑定的 patrolMemberId，找不到就显示空态，不回退到别人
    return patrolMembers.find((item) => item.id === currentUser?.patrolMemberId);
  }, [currentUser?.patrolMemberId, isPatrol, patrolMembers]);

  const myTasks = useMemo(() => {
    if (!member) return [];
    const weight: Record<PatrolTask['status'], number> = {
      accepted: 4,
      pending: 3,
      arrived: 2,
      done: 1,
    };
    return state.tasks
      .filter((task) => task.patrolId === member.id)
      .sort((a, b) => {
        const status = weight[b.status] - weight[a.status];
        if (status !== 0) return status;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [member, state.tasks]);
  const openTasks = myTasks.filter((task) => task.status !== 'done');
  const completedTasks = myTasks.filter((task) => task.status === 'done');
  const topTask = openTasks[0];

  const activeReminder = useMemo(() => {
    if (!member) return undefined;
    return (state.guardReminders ?? []).find(
      (item) =>
        item.guardName === member.name &&
        item.campusId === member.campusId &&
        (item.status === 'reminded' || item.status === 'appealed'),
    );
  }, [member, state.guardReminders]);

  const todoPath = isPatrol ? '/mobile' : '/alerts';
  const todoCount = isPatrol ? openTasks.length : activeEvents.length;

  useEffect(() => {
    if ((messages.length === 0 && !thinking) || !scrollRef.current || tab !== 'chat') return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, thinking, tab]);

  // 切换标签或角色时回到顶部，避免沿用上一个页面的滚动位置
  useEffect(() => {
    if (!scrollRef.current || tab === 'chat') return;
    scrollRef.current.scrollTop = 0;
  }, [tab, currentUser?.id]);

  useEffect(() => {
    if (!currentUser) return;
    setMessages(loadThread(currentUser.id));
    setInput('');
    setThinking(false);
    setAuditLogs(loadAgentAuditLogs());
    setThreadUserId(currentUser.id);
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser || threadUserId !== currentUser.id) return;
    saveThread(currentUser.id, messages);
  }, [messages, currentUser?.id, threadUserId]);

  if (!currentUser) return null;

  const roleLabel = ROLE_LABELS[role];
  const campus = isOps ? null : campusOf(currentUser.campusId);
  const campusLabel = isOps
    ? '全域 · 多校区'
    : campus?.shortName ?? (isPatrol ? member?.campusId : '本校区');
  const greeting = greetingOf(new Date(now).getHours());
  const d = new Date(now);
  const dateLabel = `${d.getMonth() + 1}月${d.getDate()}日 · 周${
    '日一二三四五六'[d.getDay()]
  }`;
  const timeLabel = `${pad(d.getHours())}:${pad(d.getMinutes())}`;

  const topEventAssignee = topEvent
    ? patrolNameOf(patrolMembers, topEvent.assigneeId)
    : undefined;

  const topAdvice = isPatrol
    ? activeReminder
      ? '先在手机上点「我在岗」或「申请异议」，超时才会往上报，不影响考核。'
      : topTask
        ? '建议现在打开任务页，点「开始处理」，到场后点「我到了」，做完拍照回传。'
        : '保持手机畅通，值班室派单后会第一时间出现在这里。'
    : topEvent
      ? topEvent.level === 'L3'
        ? topEvent.status === 'dispatched'
          ? `点「看现场」盯住处置进度${topEvent.broadcastSent ? '' : '，还没播报广播，可以先播报疏散词'}。`
          : '先点「看现场」核对画面，然后确认并派给最近的在线保安。'
        : '先看现场确认是否真实，再决定派单、转现场或标记误报。'
      : '没有需要马上处理的告警，有变化我会主动提醒你。';

  const guardAdvice = activeReminder
    ? '如果你现在就在岗位上，点下面「我在岗」就行；觉得提醒不对，点「看我的待办」里申请异议。'
    : topTask
      ? '到了现场再点手机，按提示一步步点就行，不用打字。'
      : '保持手机畅通，有事我会响一声提醒你。';

  const scopedEvents = isOps ? state.events : visibleEvents;
  const scopedDevices =
    state.activeCampusId === 'all'
      ? state.devices
      : state.devices.filter((device) => device.campusId === state.activeCampusId);
  const scopedDutyShifts =
    state.activeCampusId === 'all'
      ? state.dutyShifts
      : state.dutyShifts.filter((shift) => shift.campusId === state.activeCampusId);

  const todayInput: TodayInput = {
    role,
    user: currentUser,
    now,
    campusLabel,
    campuses,
    activeCampusId: state.activeCampusId,
    events: scopedEvents,
    allEvents: state.events,
    devices: scopedDevices,
    allDevices: state.devices,
    tasks: state.tasks,
    myTasks,
    openTasks,
    topTask,
    activeEvents,
    topEvent,
    pendingConfirmCount,
    member,
    activeReminder,
    guardReminders: state.guardReminders ?? [],
    dutyShifts: scopedDutyShifts,
    patrolMembers,
    metrics,
  };

  const brief = buildTodayBrief(todayInput);
  const dailyReport = buildDailyReport(todayInput);
  const weeklyReport = buildWeeklyReport(todayInput);
  const activeReport =
    reportKind === 'weekly' ? weeklyReport : reportKind === 'daily' ? dailyReport : null;
  const pendingActions = messages.filter((message) => message.pendingAction);

  const campusRows = isOps
    ? campuses
        .map((campus) => {
          const campusActive = activeEvents.filter((event) => event.campusId === campus.id);
          const campusDevices = state.devices.filter((device) => device.campusId === campus.id);
          const offlineDevices = campusDevices.filter((device) => device.status !== 'online').length;
          const campusDuty = state.dutyShifts.filter((shift) => shift.campusId === campus.id);
          const onlineDuty = campusDuty.filter((shift) => shift.status === 'online').length;
          const risk = campusActive.some((event) => event.level === 'L3')
            ? 'danger'
            : campusActive.length > 0 || offlineDevices > 0 || onlineDuty < campusDuty.length
              ? 'watch'
              : 'ok';
          return {
            campus,
            activeCount: campusActive.length,
            topEvent: campusActive[0],
            offlineDevices,
            onlineDuty,
            totalDuty: campusDuty.length,
            risk: risk as 'danger' | 'watch' | 'ok',
          };
        })
        .sort((a, b) => {
          const rank = { danger: 0, watch: 1, ok: 2 };
          return rank[a.risk] - rank[b.risk] || b.activeCount - a.activeCount;
        })
    : [];

  const agentContext: AgentContext = {
    role,
    currentUser,
    events: visibleEvents,
    allEvents: state.events ?? [],
    activeEvents,
    pendingConfirmCount,
    topEvent,
    tasks: state.tasks,
    myTasks,
    openTasks,
    topTask,
    patrolMembers,
    campuses,
    metrics,
    guardReminders: state.guardReminders ?? [],
    member,
    activeReminder,
  };

  const agentHandlers = {
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    markFalseAlarm,
    clearEvent,
    guardRespond,
    acceptTask,
    arriveTask,
  };

  const pushAssistant = (
    content: string,
    options?: { sources?: string[]; pendingAction?: AgentPendingAction },
  ) => {
    seqRef.current += 1;
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}-${seqRef.current}`,
        role: 'assistant',
        content,
        sources: options?.sources,
        pendingAction: options?.pendingAction,
      },
    ]);
  };

  const dispatchTarget = topEvent ? selectNearestPatrol(topEvent, patrolMembers) : undefined;

  /** 快捷按钮也只生成确认卡，用户点「确认执行」后才真正写入 */
  const proposeAction = (action: AgentPendingAction, content: string) => {
    appendAgentAuditLog({
      userName: currentUser.name,
      role,
      tool: action.tool,
      label: AGENT_TOOLS[action.tool].label,
      status: 'proposed',
      summary: `待确认：${action.title} · ${action.description}`,
    });
    pushAssistant(content, { pendingAction: action });
    setAuditLogs(loadAgentAuditLogs());
    toast.info('已生成待确认动作，请核对后点「确认」');
  };

  const handlePrimaryAction = () => {
    if (!topEvent) return;
    if (!dispatchTarget) {
      toast.error('本校区暂无在线保安，没法派单');
      return;
    }
    proposeAction(
      {
        id: `ACT-${Date.now()}`,
        kind: 'confirm_dispatch',
        tool: 'dispatch_event',
        title: '确认并派单',
        description: `事件 ${topEvent.id} · ${topEvent.buildingName} ${topEvent.areaName} · ${TYPE_LABELS[topEvent.type]} → ${dispatchTarget.name}（${dispatchTarget.zone}）`,
        confirmLabel: '确认派单',
        eventId: topEvent.id,
        patrolId: dispatchTarget.id,
        patrolName: dispatchTarget.name,
      },
      `准备确认并派给 ${dispatchTarget.name}。确认后才会下发任务。`,
    );
  };

  const handleBroadcast = () => {
    if (!topEvent) return;
    proposeAction(
      {
        id: `ACT-${Date.now()}`,
        kind: 'broadcast',
        tool: 'broadcast_event',
        title: '播报疏散广播',
        description: `事件 ${topEvent.id} · ${topEvent.buildingName} ${topEvent.areaName}`,
        confirmLabel: '确认播报',
        eventId: topEvent.id,
      },
      `准备播报预置疏散广播：\n“${topEvent.broadcastText ?? ''}”\n确认后才会播报。`,
    );
  };

  const handleGuardRespond = () => {
    if (!activeReminder) return;
    proposeAction(
      {
        id: `ACT-${Date.now()}`,
        kind: 'guard_respond',
        tool: 'guard_respond',
        title: '确认在岗',
        description: `${activeReminder.buildingName} · ${activeReminder.areaName}`,
        confirmLabel: '确认我在岗',
        reminderId: activeReminder.id,
      },
      '确认后会关闭这条在岗提醒，不计考核。',
    );
  };

  const confirmPendingAction = (messageId: string) => {
    const target = messages.find((message) => message.id === messageId);
    if (!target?.pendingAction) return;
    const result = executeAgentPendingAction(
      target.pendingAction,
      agentContext,
      agentHandlers,
    );
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, pendingAction: undefined }
          : message,
      ),
    );
    setAuditLogs(loadAgentAuditLogs());
    if (result.ok) {
      toast.success('已执行');
      pushAssistant(result.message, { sources: result.sources });
    } else {
      toast.error(result.message);
      pushAssistant(`没有执行：${result.message}`);
    }
  };

  const cancelPendingAction = (messageId: string) => {
    const target = messages.find((message) => message.id === messageId);
    if (!target?.pendingAction) return;
    cancelAgentPendingAction(target.pendingAction, agentContext);
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, pendingAction: undefined }
          : message,
      ),
    );
    setAuditLogs(loadAgentAuditLogs());
    toast.info('已取消');
    pushAssistant('已取消这个动作，不会写入任何变更。');
  };

  const sendMessage = (raw: string) => {
    const text = raw.trim();
    if (!text || thinking) return;
    seqRef.current += 1;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}-${seqRef.current}`, role: 'user', content: text },
    ]);
    setInput('');
    setThinking(true);
    window.setTimeout(() => {
      const result = runAgentTurn(text, agentContext);
      setThinking(false);
      pushAssistant(result.content, {
        sources: result.sources,
        pendingAction: result.pendingAction,
      });
      setAuditLogs(loadAgentAuditLogs());
    }, 260);
  };

  const askFromToday = (prompt: string) => {
    setTab('chat');
    sendMessage(prompt);
  };

  const quickPrompts = isPatrol
    ? ['今天有哪些任务？', '生成我的值守日报', '我到了', '现场情况怎么上报？', '打给值班室']
    : isOps
      ? ['今天哪个校区风险最高？', '生成跨校区日报', '今天误报情况怎么样？', '还有哪些待确认告警？']
      : ['为什么判为 L3？', '生成今日安全日报', '派最近的保安去现场', '播报疏散广播', '今天还有哪些待处理？'];

  const tabMeta = ALL_TABS.find((item) => item.id === tab) ?? ALL_TABS[0];
  const bottomTabs = bottomTabsFor(role);

  const pendingList =
    pendingActions.length > 0 ? (
      <section>
        <div className="flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">待你确认</h3>
          <span className="rounded-full bg-status-l2/10 px-2 py-0.5 text-[11px] font-medium text-status-l2">
            {pendingActions.length} 个动作
          </span>
        </div>
        <div className="mt-2 space-y-2">
          {pendingActions.map((message) => (
            <div key={message.id} className="rounded-lg border border-primary/25 bg-card p-4">
              <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                <ShieldCheck className="size-3.5" /> 待确认动作 · {message.pendingAction?.title}
              </p>
              <p className="mt-1.5 text-[14px] leading-relaxed text-foreground">
                {message.pendingAction?.description}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  className="h-11 flex-1 text-[15px]"
                  onClick={() => confirmPendingAction(message.id)}
                >
                  {message.pendingAction?.confirmLabel}
                </Button>
                <Button
                  variant="outline"
                  className="h-11 flex-1 text-[15px]"
                  onClick={() => cancelPendingAction(message.id)}
                >
                  取消
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>
    ) : null;

  const primaryCard = isPatrol ? (
    activeReminder ? (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-l2/35 bg-status-l2/10 px-2.5 py-1 text-[13px] font-medium text-status-l2">
            <Activity className="size-3.5" />
            {activeReminder.status === 'reminded' ? '在岗提醒待确认' : '已申请异议'}
          </span>
          <span className="flex items-center gap-1 text-[13px] text-muted-foreground tnum">
            <Clock3 className="size-3.5" />
            {clockOf(activeReminder.createdAt)}
          </span>
        </div>
        <h2 className="font-display mt-3 text-[18px] font-semibold leading-snug">
          {TYPE_PLAIN[activeReminder.type]}
        </h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <MapPin className="size-4 shrink-0" />
          {activeReminder.buildingName} · {activeReminder.areaName}
        </p>
        <div className="mt-3 rounded-lg bg-primary/10 p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-foreground">
            <span className="font-medium">建议：</span>
            {topAdvice}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            className="h-11 rounded-lg text-[15px]"
            onClick={handleGuardRespond}
          >
            {activeReminder.status === 'reminded' ? '我在岗' : '查看异议'}
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-lg text-[15px]">
            <Link to="/mobile?tab=active">去任务页</Link>
          </Button>
        </div>
      </>
    ) : topTask ? (
      <>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-l2/35 bg-status-l2/10 px-2.5 py-1 text-[13px] font-medium text-status-l2">
            <ClipboardList className="size-3.5" />
            {topTask.status === 'pending' ? '新任务待处理' : '任务进行中'}
          </span>
          <span className="flex items-center gap-1 text-[13px] text-muted-foreground tnum">
            <Clock3 className="size-3.5" />
            {clockOf(topTask.createdAt)}
          </span>
        </div>
        <h2 className="font-display mt-3 text-[18px] font-semibold leading-snug">{topTask.title}</h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <MapPin className="size-4 shrink-0" />
          {campusLabel} · {topTask.location}
        </p>
        <div className="mt-3 rounded-lg bg-primary/10 p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-foreground">
            <span className="font-medium">建议：</span>
            {topAdvice}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button asChild className="h-11 rounded-lg text-[15px]">
            <Link to={`/mobile?tab=${topTask.status === 'pending' ? 'pending' : 'active'}`}>
              {topTask.status === 'pending' ? '去处理任务' : '继续处理'}
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-lg text-[15px]">
            <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
              <Phone className="size-4" /> 值班室
            </a>
          </Button>
        </div>
      </>
    ) : (
      <>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-status-online/35 bg-status-online/10 px-2.5 py-1 text-[13px] font-medium text-status-online">
            <ShieldCheck className="size-3.5" /> 当前无待办
          </span>
        </div>
        <h2 className="font-display mt-3 text-[18px] font-semibold leading-snug">今天的任务都做完了</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
          值班室派了新任务，我会第一时间在这里提醒你。
        </p>
        <div className="mt-3 rounded-lg bg-primary/10 p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 建议
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{topAdvice}</p>
        </div>
      </>
    )
  ) : topEvent ? (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <LevelBadge level={topEvent.level} compact />
          <span className="truncate text-[14px] text-muted-foreground">
            {STATUS_LABELS[topEvent.status]}
          </span>
        </div>
        <span className="flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground tnum">
          <Clock3 className="size-3.5" />
          已持续 {formatElapsed(now - new Date(topEvent.createdAt).getTime())}
        </span>
      </div>
      <h2 className="font-display mt-3 text-[18px] font-semibold leading-snug">
        {topEvent.buildingName} · {TYPE_LABELS[topEvent.type]}事件
      </h2>
      <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
        <MapPin className="size-4 shrink-0" />
        {campusOf(topEvent.campusId)?.shortName ?? ''} {topEvent.buildingName}{' '}
        {topEvent.floor} {topEvent.areaName}
      </p>
      <div className="mt-3 rounded-lg bg-primary/10 p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
          <Sparkles className="size-3.5" /> 为什么现在提醒你
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{brief.whyPrimary}</p>
        <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-foreground">
          <span className="font-medium">建议：</span>
          {topAdvice}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button asChild className="h-11 rounded-lg text-[15px]">
          <Link to={`/alerts/${topEvent.id}`}>看现场</Link>
        </Button>
        {isSafety && !topEvent.assigneeId ? (
          <Button
            variant="outline"
            className="h-11 rounded-lg text-[15px]"
            disabled={!dispatchTarget}
            onClick={handlePrimaryAction}
          >
            {dispatchTarget ? '确认并派单' : '本校区暂无在线保安'}
          </Button>
        ) : isSafety && !topEvent.broadcastSent && topEvent.broadcastText ? (
          <Button
            variant="outline"
            className="h-11 rounded-lg text-[15px]"
            onClick={handleBroadcast}
          >
            <Volume2 className="size-4" /> 播报广播
          </Button>
        ) : (
          <Button asChild variant="outline" className="h-11 rounded-lg text-[15px]">
            <Link to="/map">看地图</Link>
          </Button>
        )}
      </div>
    </>
  ) : (
    <>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-status-online/35 bg-status-online/10 px-2.5 py-1 text-[13px] font-medium text-status-online">
        <ShieldCheck className="size-3.5" /> 当前无活跃告警
      </span>
      <h2 className="font-display mt-3 text-[18px] font-semibold leading-snug">一切平稳</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
        没有需要马上处理的告警，我会继续替你盯着，有变化会主动提醒。
      </p>
    </>
  );

  const speakBrief = () => {
    const text = `助手提醒你。${brief.headline}。${brief.summary}。${guardAdvice}`;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
        toast.success('助手正在念给你听');
        return;
      }
    } catch {
      // 不支持语音时退回到文字提示
    }
    toast.info(brief.headline);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="relative shrink-0 overflow-hidden bg-primary px-4 pb-4 pt-4 text-primary-foreground">
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary-foreground/20 bg-primary-foreground/10">
              <Sparkles className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight">
                {isPatrol ? '个人助手 · 值守' : isOps ? '个人助手 · 区域安全' : '个人助手 · 校园安全'}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-primary-foreground/80">
                {roleLabel} · {campusLabel}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isPatrol && tab !== 'chat' ? (
              <button
                type="button"
                onClick={() => setTab('chat')}
                className="inline-flex items-center gap-1 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-1.5 text-[12px] font-medium text-primary-foreground/90 active:bg-primary-foreground/20"
              >
                <MessageCircle className="size-3.5" /> 问助手
              </button>
            ) : null}
            <span className="rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-2.5 py-1 text-[12px] tnum text-primary-foreground/85">
              {timeLabel}
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-primary-foreground/15 text-[13px] font-semibold text-primary-foreground">
              {currentUser.name.slice(0, 1)}
            </span>
          </div>
        </div>

        {tab === 'today' ? (
          <>
            <p className={cn('mt-4 text-primary-foreground/80', isPatrol ? 'text-[14px]' : 'text-[11px]')}>
              {dateLabel}
            </p>
            <h1
              className={cn(
                'font-display mt-1 text-[24px] font-semibold leading-tight',
              )}
            >
              {greeting}，{currentUser.name}
            </h1>
            <p className={cn('mt-1 text-primary-foreground/80', isPatrol ? 'text-[15px]' : 'text-[13px]')}>
              {isPatrol
                ? '有事我会主动提醒你，不用自己翻'
                : isOps
                  ? `${brief.periodLabel} · 跨校区异常和周报我先替你看一遍`
                  : `${brief.periodLabel} · 只把需要你决定的事放最前面`}
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display mt-4 text-[24px] font-semibold leading-tight">{tabMeta.title}</h1>
            <p className="mt-1 text-[13px] text-primary-foreground/80">{tabMeta.subtitle}</p>
          </>
        )}
      </header>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
        {isPatrol && !member && (tab === 'today' || tab === 'tasks') ? (
          <div className="rounded-lg border border-border bg-card">
            <EmptyState
              icon={<UserRound className="size-5" />}
              title="没有找到你的保安档案"
              description="当前账号还没绑定保安身份，看不到任务和在岗提醒。请联系值班室或项目经理绑定后再用。"
              action={
                <Button asChild variant="outline" className="h-11 text-[15px]">
                  <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                    <Phone className="size-4" /> 打给值班室
                  </a>
                </Button>
              }
            />
          </div>
        ) : null}

        {tab === 'today' && isPatrol && member ? (
          <div className="space-y-3">
            {pendingList}
            <section
              className={cn(
                'rounded-lg border-2 bg-card p-4',
                activeReminder
                  ? 'border-status-l2/50'
                  : topTask
                    ? 'border-primary/35'
                    : 'border-status-online/35',
              )}
            >
              {activeReminder ? (
                <>
                  <span className="inline-flex items-center gap-2 rounded-full bg-status-l2/10 px-3 py-1.5 text-[15px] font-semibold text-status-l2">
                    <Activity className="size-4" /> 助手提醒你
                  </span>
                  <h2 className="font-display mt-2.5 text-[24px] font-bold leading-snug">
                    {TYPE_PLAIN[activeReminder.type]}
                  </h2>
                  <p className="mt-2 flex items-center gap-2 text-[18px] text-foreground">
                    <MapPin className="size-5 shrink-0" />
                    {activeReminder.buildingName} · {activeReminder.areaName}
                  </p>
                  <p className="mt-3 rounded-lg bg-primary/10 p-3 text-[16px] leading-relaxed text-foreground">
                    {guardAdvice}
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {activeReminder.status === 'reminded' ? (
                      <Button
                        className="h-12 w-full rounded-lg text-[17px] font-semibold"
                        onClick={handleGuardRespond}
                      >
                        我在岗
                      </Button>
                    ) : (
                      <Button asChild className="h-12 w-full rounded-lg text-[17px] font-semibold">
                        <Link to="/mobile?tab=active">看我的异议</Link>
                      </Button>
                    )}
                    <Button asChild variant="outline" className="h-12 w-full rounded-lg text-[17px]">
                      <Link to="/mobile?tab=active">看我的待办</Link>
                    </Button>
                  </div>
                </>
              ) : topTask ? (
                <>
                  <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-[15px] font-semibold text-primary">
                    <ClipboardList className="size-4" /> 现在做这一件
                  </span>
                  <h2 className="font-display mt-2.5 text-[24px] font-bold leading-snug">{topTask.title}</h2>
                  <p className="mt-2 flex items-center gap-2 text-[18px] text-foreground">
                    <MapPin className="size-5 shrink-0" />
                    {campusLabel} · {topTask.location}
                  </p>
                  <p className="mt-2.5 rounded-lg bg-primary/10 p-3 text-[16px] leading-relaxed text-foreground">
                    {openTasks.length > 1
                      ? `做完这一件，还有 ${openTasks.length - 1} 件。不着急，我一件一件提醒你。`
                      : '今天只剩这一件，做完就可以歇一会儿。'}
                  </p>
                  <div className="mt-4 space-y-3">
                    <Button asChild className="h-12 w-full rounded-lg text-[17px] font-semibold">
                      <Link
                        to={`/mobile?tab=${topTask.status === 'pending' ? 'pending' : 'active'}`}
                      >
                        去处理
                      </Link>
                    </Button>
                    <Button asChild variant="outline" className="h-12 w-full rounded-lg text-[17px]">
                      <Link to="/mobile?tab=active">看全部待办</Link>
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-2 rounded-full bg-status-online/10 px-3 py-1.5 text-[15px] font-semibold text-status-online">
                    <ShieldCheck className="size-4" /> 现在没事
                  </span>
                  <h2 className="font-display mt-3 text-[24px] font-bold leading-snug">今天的活都干完了</h2>
                  <p className="mt-2 text-[18px] leading-relaxed text-foreground">
                    保持手机畅通，有事我会响一声提醒你。
                  </p>
                </>
              )}
            </section>


            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="outline"
                className="h-12 w-full rounded-lg px-2 text-[17px]"
                onClick={speakBrief}
              >
                <Volume2 className="size-5 shrink-0" /> 听一遍
              </Button>
              <Button asChild variant="outline" className="h-12 w-full rounded-lg px-2 text-[17px]">
                <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                  <Phone className="size-5 shrink-0" /> 打给值班室
                </a>
              </Button>
            </div>
          </div>
        ) : null}

        {tab === 'today' && !isPatrol ? (
          <div className="space-y-5">
            {pendingList}
            <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
                  <span className="relative inline-flex size-2 rounded-full bg-primary" />
                </span>
                {brief.periodLabel} · {brief.generatedLabel}
              </span>
              <span>按当前数据实时整理</span>
            </div>

            <section>
              <div className="mb-2 flex items-end justify-between px-0.5">
                <h2 className="font-display text-[18px] font-semibold">需要你现在决定</h2>
                <span className="text-[12px] text-muted-foreground">
                  {topEvent ? (isOps ? '先看风险最高的校区' : '先处理这一件') : '当前无异常'}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-card p-4">
                {primaryCard}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-end justify-between px-0.5">
                <h2 className="font-display text-[18px] font-semibold">报告草稿</h2>
                <button
                  type="button"
                  onClick={() => setTab('reports')}
                  className="text-[13px] font-medium text-primary"
                >
                  全部报告 →
                </button>
              </div>
              <div className="space-y-3">
                <ReportPreviewCard
                  report={dailyReport}
                  tag="实时草稿"
                  onOpen={() => setReportKind('daily')}
                  onCopy={() => void copyText(dailyReport.fullText, '日报已复制')}
                />
                <ReportPreviewCard
                  report={weeklyReport}
                  tag="实时草稿"
                  onOpen={() => setReportKind('weekly')}
                  onCopy={() => void copyText(weeklyReport.fullText, '周报已复制')}
                />
              </div>
            </section>

            {isOps ? (
              <section>
                <div className="mb-2 flex items-end justify-between px-0.5">
                  <h2 className="font-display text-[18px] font-semibold">各校区风险</h2>
                  <button
                    type="button"
                    onClick={() => setTab('campuses')}
                    className="text-[13px] font-medium text-primary"
                  >
                    看全部校区 →
                  </button>
                </div>
                <div className="space-y-2">
                  {campusRows.slice(0, 3).map((row) => (
                    <div
                      key={row.campus.id}
                      className="flex items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-3"
                    >
                      <span
                        className={cn(
                          'size-2.5 shrink-0 rounded-full',
                          row.risk === 'danger'
                            ? 'bg-status-l3'
                            : row.risk === 'watch'
                              ? 'bg-status-l2'
                              : 'bg-status-online',
                        )}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-medium">{row.campus.shortName}</p>
                        <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                          {row.activeCount > 0 ? `活跃告警 ${row.activeCount} 条` : '无活跃告警'}
                          {row.offlineDevices > 0 ? ` · 离线 ${row.offlineDevices} 台` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-medium text-muted-foreground">
                        {row.onlineDuty}/{row.totalDuty} 在岗
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            <section>
              <div className="mb-2 flex items-end justify-between px-0.5">
                <h2 className="font-display text-[18px] font-semibold">当前关注</h2>
                <span className="text-[12px] text-muted-foreground">打开页面时按最新数据刷新</span>
              </div>
              <div className="rounded-lg border border-border bg-card p-2">
                {brief.watching.map((item) => (
                  <div key={item.title} className="flex items-center gap-3 px-2.5 py-2.5">
                    <span className="relative flex size-2.5 shrink-0">
                      {item.status !== 'ok' ? (
                        <span
                          className={cn(
                            'absolute inline-flex h-full w-full animate-ping rounded-full opacity-40',
                            watchDot[item.status],
                          )}
                        />
                      ) : null}
                      <span
                        className={cn(
                          'relative inline-flex size-2.5 rounded-full',
                          watchDot[item.status],
                        )}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium">{item.title}</p>
                      <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {item.detail}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 text-[11px] font-medium',
                        item.status === 'alert'
                          ? 'text-status-l3'
                          : item.status === 'watch'
                            ? 'text-status-l2'
                            : 'text-status-online',
                      )}
                    >
                      {watchLabel[item.status]}
                    </span>
                  </div>
                ))}
                <p className="px-2.5 pb-1.5 pt-1 text-[11px] text-muted-foreground">
                  已整理：{brief.agentDid.slice(0, 2).join(' · ')}
                </p>
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'chat' ? (
          <div className="space-y-5">
            <button
              type="button"
              onClick={() => setTab('today')}
              className="inline-flex items-center gap-1 text-[13px] font-medium text-primary"
            >
              ← 返回今天
            </button>
            {messages.length === 0 && !thinking ? (
              <section className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <p className="text-[16px] font-semibold">我是你的个人助手</p>
                    <p className="text-[12px] text-muted-foreground">
                      按你的角色读取当前告警、任务和设备数据回答
                    </p>
                  </div>
                </div>
                <div className="mt-3 rounded-lg bg-primary/10 p-3 text-[13px] leading-relaxed text-foreground">
                  可以直接问我今天的风险、任务和日报；也可以让我派单、播报广播或确认任务——写操作都会先给你「待确认动作」卡，确认后才执行。
                </div>
              </section>
            ) : null}

            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-lg rounded-br-sm bg-primary px-3.5 py-2.5 text-[15px] leading-relaxed text-primary-foreground">
                    {message.content}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="max-w-[86%] space-y-2">
                    <div className="whitespace-pre-line rounded-lg rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-[15px] leading-relaxed text-foreground">
                      {message.content}
                      {message.sources?.length ? (
                        <div className="mt-2 border-t border-border/70 pt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                          依据：{message.sources.join(' · ')}
                        </div>
                      ) : null}
                    </div>
                    {message.pendingAction ? (
                      <div className="rounded-lg border border-primary/25 bg-card p-3 shadow-sm">
                        <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                          <ShieldCheck className="size-3.5" /> 待确认动作 ·{' '}
                          {message.pendingAction.title}
                        </p>
                        <p className="mt-1.5 text-[14px] leading-relaxed text-foreground">
                          {message.pendingAction.description}
                        </p>
                        <div className="mt-3 flex gap-2">
                          <Button
                            className="h-11 flex-1 rounded-md text-[15px]"
                            onClick={() => confirmPendingAction(message.id)}
                          >
                            {message.pendingAction.confirmLabel}
                          </Button>
                          <Button
                            variant="outline"
                            className="h-11 flex-1 rounded-md text-[15px]"
                            onClick={() => cancelPendingAction(message.id)}
                          >
                            取消
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            )}

            {thinking ? (
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Sparkles className="size-4" />
                </span>
                <div className="rounded-lg rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-[14px] text-muted-foreground">
                  正在查看当前数据…
                </div>
              </div>
            ) : null}

            <section>
              <h3 className="text-[15px] font-semibold">试试这样问</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    disabled={thinking}
                    className="rounded-full border border-border bg-card px-3 py-2 text-left text-[13px] text-muted-foreground transition-colors active:bg-primary/10 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'tasks' && isPatrol && member ? (
          <div className="space-y-4">
            {pendingList}
            {activeReminder ? (
              <section className="rounded-lg border-2 border-status-l2/50 bg-card p-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-status-l2/10 px-3 py-1.5 text-[14px] font-semibold text-status-l2">
                  <Activity className="size-4" /> 在岗提醒
                </span>
                <p className="mt-2.5 text-[18px] font-bold leading-snug">
                  {TYPE_PLAIN[activeReminder.type]}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-[16px] text-foreground">
                  <MapPin className="size-4 shrink-0" />
                  {activeReminder.buildingName} · {activeReminder.areaName}
                </p>
                {activeReminder.status === 'reminded' ? (
                  <Button
                    className="mt-3 h-12 w-full rounded-lg text-[17px] font-semibold"
                    onClick={handleGuardRespond}
                  >
                    我在岗
                  </Button>
                ) : (
                  <p className="mt-3 rounded-lg bg-primary/10 p-3 text-[15px] text-foreground">
                    已提交异议，等待值班室核实。
                  </p>
                )}
              </section>
            ) : null}

            <div className="flex items-end justify-between px-0.5">
              <div>
                <p className="text-[19px] font-bold">今天还有 {openTasks.length} 件</p>
                <p className="mt-0.5 text-[14px] text-muted-foreground">
                  做完一件，我自动划掉一件
                </p>
              </div>
              {completedTasks.length > 0 ? (
                <span className="rounded-full bg-status-online/10 px-2.5 py-1 text-[13px] font-medium text-status-online">
                  已完成 {completedTasks.length}
                </span>
              ) : null}
            </div>

            {openTasks.length > 0 ? (
              openTasks.map((task) => (
                <section key={task.id} className="rounded-lg border border-border bg-card p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[13px] font-medium',
                        task.priority === 'high'
                          ? 'bg-status-l3/10 text-status-l3'
                          : 'bg-primary/10 text-primary',
                      )}
                    >
                      {task.priority === 'high' ? '要紧' : '普通'}
                    </span>
                    <span className="text-[13px] text-muted-foreground tnum">
                      {clockOf(task.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[18px] font-semibold leading-snug">{task.title}</p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[16px] text-foreground">
                    <MapPin className="size-4 shrink-0" />
                    {task.location}
                  </p>
                  <Button asChild className="mt-3 h-12 w-full rounded-lg text-[17px] font-semibold">
                    <Link to={`/mobile?tab=${task.status === 'pending' ? 'pending' : 'active'}`}>
                      {task.status === 'pending' ? '去处理' : '继续处理'}
                    </Link>
                  </Button>
                </section>
              ))
            ) : (
              <section className="rounded-lg border border-status-online/35 bg-card p-5 text-center">
                <CheckCircle2 className="mx-auto size-9 text-status-online" />
                <p className="mt-2 text-[18px] font-bold">今天没有待办</p>
                <p className="mt-1 text-[16px] text-muted-foreground">新任务来了我会提醒你</p>
              </section>
            )}

            <Button asChild variant="outline" className="h-12 w-full rounded-lg text-[17px]">
              <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                <Phone className="size-5" /> 打给值班室
              </a>
            </Button>
          </div>
        ) : null}

        {tab === 'tasks' && isSafety ? (
          <div className="space-y-5">
            <section className="rounded-lg border border-border bg-card p-4">
              <p className="text-[12px] text-muted-foreground">需要你处置的告警</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <p className="text-[28px] font-semibold leading-none tnum">
                  {activeEvents.length}
                  <span className="ml-1 text-[13px] font-normal text-muted-foreground">条活跃</span>
                </p>
                <p className="pb-0.5 text-right text-[12px] text-muted-foreground">
                  其中 {pendingConfirmCount} 条待确认 · 按等级和时长排序
                </p>
              </div>
            </section>

            {pendingList}

            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold">活跃告警</h3>
                <Link to="/alerts" className="flex items-center gap-0.5 text-[13px] text-primary">
                  打开告警中心 <ChevronRight className="size-3.5" />
                </Link>
              </div>
              <div className="mt-2 space-y-2">
                {activeEvents.length > 0 ? (
                  activeEvents.map((event) => (
                    <Link
                      key={event.id}
                      to={`/alerts/${event.id}`}
                      className="flex items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Activity className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <LevelBadge level={event.level} compact />
                          <span className="truncate text-[14px] font-medium">
                            {event.buildingName} {TYPE_LABELS[event.type]}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-[12px] text-muted-foreground">
                          {STATUS_LABELS[event.status]} · {event.areaName}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))
                ) : (
                  <p className="rounded-lg border border-border bg-card px-3.5 py-4 text-[14px] text-muted-foreground">
                    当前没有活跃告警。
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'campuses' && isOps ? (
          <div className="space-y-4">
            <section className="rounded-lg border border-border bg-card p-4">
              <p className="text-[12px] text-muted-foreground">跨校区风险排序</p>
              <p className="mt-1 text-[18px] font-semibold">
                {campusRows.some((row) => row.risk !== 'ok')
                  ? `${campusRows.filter((row) => row.risk !== 'ok').length} 个校区需要你关注`
                  : '各校区当前平稳'}
              </p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                按 L3、活跃告警、设备离线和值班缺口综合排序
              </p>
            </section>

            {campusRows.map((row) => (
              <section key={row.campus.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[17px] font-semibold">{row.campus.shortName}</p>
                    <p className="mt-0.5 text-[12px] text-muted-foreground">{row.campus.name}</p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[12px] font-medium',
                      row.risk === 'danger'
                        ? 'bg-status-l3/10 text-status-l3'
                        : row.risk === 'watch'
                          ? 'bg-status-l2/10 text-status-l2'
                          : 'bg-status-online/10 text-status-online',
                    )}
                  >
                    {row.risk === 'danger' ? '高风险' : row.risk === 'watch' ? '需关注' : '平稳'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-md bg-muted px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">{row.activeCount}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">活跃告警</p>
                  </div>
                  <div className="rounded-md bg-muted px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">{row.offlineDevices}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">离线设备</p>
                  </div>
                  <div className="rounded-md bg-muted px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">
                      {row.onlineDuty}/{row.totalDuty}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">值班在线</p>
                  </div>
                </div>
                {row.topEvent ? (
                  <p className="mt-3 rounded-md bg-status-l3/5 px-3 py-2 text-[13px] leading-relaxed text-foreground">
                    当前重点：{row.topEvent.level} {row.topEvent.buildingName}{' '}
                    {TYPE_LABELS[row.topEvent.type]}（{STATUS_LABELS[row.topEvent.status]}）
                  </p>
                ) : null}
                <Button
                  variant="outline"
                  className="mt-3 h-11 w-full rounded-md text-[15px]"
                  onClick={() => {
                    setActiveCampus(row.campus.id);
                    navigate('/alerts');
                  }}
                >
                  看该校告警
                </Button>
              </section>
            ))}
          </div>
        ) : null}

        {tab === 'reports' && !isPatrol ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-primary/10 p-3.5 text-[13px] leading-relaxed text-foreground">
              日报、周报都是按当前数据实时生成的草稿，请核对后再复制转发；周报可以存入「安全报告」留档。
            </div>
            <ReportPreviewCard
              report={dailyReport}
              tag="实时草稿"
              onOpen={() => setReportKind('daily')}
              onCopy={() => void copyText(dailyReport.fullText, '日报已复制')}
            />
            <ReportPreviewCard
              report={weeklyReport}
              tag="实时草稿"
              onOpen={() => setReportKind('weekly')}
              onCopy={() => void copyText(weeklyReport.fullText, '周报已复制')}
              onSave={() => {
                const reportId = createReport('weekly');
                toast.success('已存入安全报告', { description: `报告编号 ${reportId}` });
              }}
            />
          </div>
        ) : null}

        {tab === 'me' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[18px] font-semibold text-primary">
                {currentUser.name.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="text-[17px] font-semibold">{currentUser.name}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  {currentUser.title}
                </p>
              </div>
            </div>

            <div>
              <p className="mb-2 text-[14px] font-medium text-muted-foreground">
                切换角色（演示）
              </p>
              <div className="space-y-2">
                {users.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => {
                      switchUser(user.id);
                      setTab('today');
                      toast.success(`已切换为 ${user.name} · ${user.roleLabel}`);
                    }}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors',
                      user.id === currentUser.id
                        ? 'border-primary/40 bg-primary/10'
                        : 'border-border bg-card',
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <UserRound className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium">
                        {user.name} · {user.roleLabel}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                        {user.title}
                      </span>
                    </span>
                    {user.id === currentUser.id ? (
                      <span className="text-[13px] font-medium text-primary">当前</span>
                    ) : (
                      <ArrowRightLeft className="size-4 text-muted-foreground" />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {!isPatrol ? (
              <Button
                variant="outline"
                className="h-11 w-full rounded-lg text-[15px]"
                onClick={() => {
                  setAuditLogs(loadAgentAuditLogs());
                  setAuditOpen(true);
                }}
              >
                <ClipboardList className="size-4" /> 查看执行记录
              </Button>
            ) : null}

            <Button
              variant="outline"
              className={cn(
                'w-full rounded-lg',
                isPatrol ? 'h-12 text-[17px]' : 'h-11 text-[15px]',
              )}
              onClick={() => {
                if (isEmbedded) {
                  window.parent.postMessage(
                    { type: 'cs-switch-to-pc', path: ROLE_HOME[role] },
                    window.location.origin,
                  );
                } else {
                  setMode('pc');
                  navigate(ROLE_HOME[role]);
                }
              }}
            >
              <Monitor className="size-4" /> 切换到 PC 看板
            </Button>

            <Button
              variant="outline"
              className={cn(
                'w-full rounded-lg border-destructive/30 text-destructive',
                isPatrol ? 'h-12 text-[17px]' : 'h-11 text-[15px]',
              )}
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut className="size-4" /> 退出登录
            </Button>
          </div>
        ) : null}
      </main>

      {tab === 'chat' ? (
        <div className="shrink-0 border-t border-border bg-card px-4 pb-2 pt-3 backdrop-blur">
          <div className="flex items-end gap-2 rounded-lg border border-border bg-background p-2">
            <button
              type="button"
              aria-label="语音输入"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-primary shadow-sm"
              onClick={() =>
                toast.info('演示版：语音输入会在识别后转成文字发送', {
                  description: '当前可直接输入，或点快捷指令演示',
                })
              }
            >
              <Mic className="size-[18px]" />
            </button>
            <Input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage(input);
                }
              }}
              aria-label="给个人助手发消息"
              placeholder="问一句，或说一句…"
              className="h-10 min-w-0 flex-1 border-0 bg-transparent px-1 text-[15px] shadow-none focus-visible:ring-0"
            />
            <button
              type="button"
              aria-label="发送"
              disabled={!input.trim() || thinking}
              onClick={() => sendMessage(input)}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm disabled:opacity-40"
            >
              <Send className="size-[18px]" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">
            演示版：写操作需确认；工具调用与结果仅保存在本地浏览器
          </p>
        </div>
      ) : null}

      <nav
        className={cn(
          'grid shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]',
          isPatrol ? 'grid-cols-3' : 'grid-cols-4',
        )}
      >
        {bottomTabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const badge =
            item.id === 'tasks'
              ? todoCount
              : item.id === 'campuses'
                ? campusRows.filter((row) => row.risk !== 'ok').length
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center gap-1 transition-colors',
                isPatrol ? 'py-3.5' : 'py-2.5',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className={isPatrol ? 'size-6' : 'size-5'} />
              <span
                className={cn(
                  'font-medium',
                  isPatrol ? 'text-[15px]' : 'text-[11px]',
                )}
              >
                {item.label}
              </span>
              {badge > 0 ? (
                <span className="absolute right-[calc(50%-20px)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-l3 px-1 text-[10px] font-medium text-primary-foreground tnum">
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <Sheet
        open={reportKind !== null}
        onOpenChange={(open) => {
          if (!open) setReportKind(null);
        }}
      >
        <SheetContent side="bottom" className="mx-auto max-h-[88%] max-w-[430px] rounded-t-lg p-0">
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="text-[18px]">
              {reportKind === 'weekly' ? weeklyReport.periodTag : '今日安全日报'}
            </SheetTitle>
            <p className="text-[12px] text-muted-foreground">
              {activeReport?.periodTag} · {activeReport?.generatedAt}
            </p>
          </SheetHeader>
          {activeReport ? (
            <div className="space-y-4 overflow-y-auto px-5 py-4">
              <div className="rounded-lg bg-muted p-3.5">
                <p className="text-[16px] font-semibold leading-snug">{activeReport.title}</p>
                <p className="mt-1 text-[12px] text-muted-foreground">
                  {currentUser.name} · {roleLabel} · {campusLabel}
                </p>
              </div>
              {activeReport.sections.map((section, index) => (
                <section key={section.heading}>
                  <h3 className="text-[14px] font-semibold">
                    {index + 1}. {section.heading}
                  </h3>
                  <div className="mt-1.5 space-y-1.5">
                    {section.lines.map((line) => (
                      <p
                        key={line}
                        className="flex gap-2 text-[13px] leading-relaxed text-foreground"
                      >
                        <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary/60" />
                        <span>{line}</span>
                      </p>
                    ))}
                  </div>
                </section>
              ))}
              <p className="rounded-lg border border-border bg-muted px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                本报告由个人助手按当前数据实时生成，仅为草稿，需人工审核后再上报。
              </p>
              <div className="flex gap-2 pb-2">
                <Button
                  className="h-11 flex-1 rounded-md text-[15px]"
                  onClick={() =>
                    void copyText(
                      activeReport.fullText,
                      reportKind === 'weekly' ? '周报已复制' : '日报已复制',
                    )
                  }
                >
                  <Copy className="size-4" /> 复制全文
                </Button>
                <Button
                  variant="outline"
                  className="h-11 rounded-md px-4 text-[15px]"
                  onClick={() => setReportKind(null)}
                >
                  关闭
                </Button>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={auditOpen} onOpenChange={setAuditOpen}>
        <SheetContent side="bottom" className="mx-auto max-h-[85%] max-w-[430px] rounded-t-lg p-0">
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="text-[18px]">执行记录</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 overflow-y-auto px-5 py-4">
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              演示版记录最近 50 条本地工具调用、确认与拦截结果。
            </p>
            {auditLogs.length === 0 ? (
              <p className="rounded-lg bg-muted/50 px-3.5 py-3 text-[14px] text-muted-foreground">
                还没有执行记录，去问问助手或点一个快捷指令试试。
              </p>
            ) : (
              auditLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-border bg-card px-3.5 py-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-medium">
                      {log.label}
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[12px] font-medium',
                        auditStatusClass(log.status),
                      )}
                    >
                      {AUDIT_STATUS_LABEL[log.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed text-foreground">
                    {log.summary}
                  </p>
                  <p className="mt-1 text-[12px] text-muted-foreground">
                    {log.userName} · {clockOf(log.at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};

const AUDIT_STATUS_LABEL: Record<AgentAuditStatus, string> = {
  done: '已执行',
  proposed: '待你同意',
  blocked: '已拦截',
  cancelled: '已取消',
};

const auditStatusClass = (status: AgentAuditStatus): string => {
  if (status === 'done') return 'bg-status-online/10 text-status-online';
  if (status === 'proposed') return 'bg-status-l2/10 text-status-l2';
  if (status === 'blocked') return 'bg-status-l3/10 text-status-l3';
  return 'bg-muted text-muted-foreground';
};

export default MobileAgentPage;