import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Brain,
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
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  UserRound,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';

import { MobileTabBar, mobileBottomTabsOf } from '@/components/mobile-tab-bar';
import { LevelBadge } from '@/components/security/badges';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useNow } from '@/hooks/use-now';
import {
  cancelAgentPendingAction,
  executeAgentPendingAction,
  getAgentToolSummary,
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
  buildMemoryFacts,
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
const MEMORY_OFF_KEY = 'campus-safety-agent-memory-off-v1';
const THREAD_KEY = 'campus-safety-agent-thread-v1';

type AgentTab = 'today' | 'chat' | 'tasks' | 'campuses' | 'reports' | 'memories' | 'me';
type TabIcon = React.ComponentType<{ className?: string; strokeWidth?: number }>;

const ALL_TABS: {
  id: AgentTab;
  label: string;
  title: string;
  subtitle: string;
  icon: TabIcon;
}[] = [
  {
    id: 'today',
    label: '今天',
    title: '今天',
    subtitle: '安盾主动提醒你',
    icon: Sun,
  },
  {
    id: 'chat',
    label: '问安盾',
    title: '问安盾',
    subtitle: '有需要再开口，平时由安盾先提醒你',
    icon: MessageCircle,
  },
  {
    id: 'tasks',
    label: '待办',
    title: '待办',
    subtitle: '现在要做的活都在这',
    icon: ClipboardList,
  },
  {
    id: 'campuses',
    label: '校区',
    title: '校区风险',
    subtitle: '跨校区异常和薄弱点',
    icon: MapPin,
  },
  {
    id: 'reports',
    label: '报告',
    title: '自动报告',
    subtitle: '日报、周报自动生成，不用自己写',
    icon: FileText,
  },
  {
    id: 'memories',
    label: '记忆',
    title: '记忆',
    subtitle: '安盾对你的长期了解，可随时修改或忘掉',
    icon: Brain,
  },
  {
    id: 'me',
    label: '我的',
    title: '我的',
    subtitle: '账号与演示设置',
    icon: UserRound,
  },
];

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

const remainText = (deadline: string | undefined, now: number): string | null => {
  if (!deadline) return null;
  const diff = Math.max(0, Math.floor((new Date(deadline).getTime() - now) / 1000));
  if (diff <= 0) return '已超时';
  return `${String(Math.floor(diff / 60)).padStart(2, '0')}:${String(diff % 60).padStart(2, '0')}`;
};

const greetingOf = (hour: number): string => {
  if (hour < 5) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
};

const loadMemoryOff = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MEMORY_OFF_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
};

const loadThread = (userId: string): AgentMessage[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(THREAD_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, AgentMessage[]>) : {};
    return Array.isArray(all[userId]) ? all[userId] : [];
  } catch {
    return [];
  }
};

const saveThread = (userId: string, messages: AgentMessage[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(THREAD_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, AgentMessage[]>) : {};
    all[userId] = messages.slice(-30);
    window.localStorage.setItem(THREAD_KEY, JSON.stringify(all));
  } catch {
    // 本地存储不可用时只保留当前会话
  }
};

const copyText = async (text: string, successMessage: string): Promise<void> => {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(successMessage);
    return;
  } catch {
    // 回退到临时 textarea
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
    toast.success(successMessage);
  } catch {
    toast.info('当前浏览器未授权复制，可长按正文手动复制');
  } finally {
    area.remove();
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
}> = ({ report, tag, onOpen, onCopy }) => (
  <div className="rounded-2xl border border-border bg-white p-4">
    <div className="flex items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#E6EEF8] text-primary">
        <FileText className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[15px] font-semibold leading-snug">{report.title}</p>
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium',
              report.status === 'auto'
                ? 'bg-status-online/10 text-status-online'
                : 'bg-status-l2/10 text-status-l2',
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
    <div className="mt-3 space-y-1.5 rounded-2xl bg-[#F7F9FC] p-3">
      {report.sections.slice(0, 2).map((section) => (
        <p key={section.heading} className="truncate text-[12px] leading-relaxed text-[#172736]">
          <span className="font-medium">{section.heading}：</span>
          {section.lines[0]}
        </p>
      ))}
    </div>
    <div className="mt-3 flex gap-2">
      <Button className="h-10 flex-1 rounded-xl text-[14px]" onClick={onOpen}>
        <FileText className="size-4" /> 看全文
      </Button>
      <Button
        variant="outline"
        className="h-10 rounded-xl px-3"
        aria-label={`复制${report.periodTag}`}
        onClick={onCopy}
      >
        <Copy className="size-4" />
      </Button>
    </div>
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
  } = useAppStore();

  const role = currentUser?.role ?? 'safety';
  const isPatrol = role === 'patrol';
  const isOps = role === 'ops';
  const isSafety = role === 'safety';

  const bottomTabItems = mobileBottomTabsOf(role);
  const bottomTabIds: AgentTab[] = bottomTabItems.map((item) => item.id as AgentTab);
  const allowedTabIds: AgentTab[] = isPatrol
    ? [...bottomTabIds, 'memories']
    : [...bottomTabIds, 'chat', 'memories'];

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
  const [roleOpen, setRoleOpen] = useState(false);
  const [reportKind, setReportKind] = useState<'daily' | 'weekly' | null>(null);
  const [auditLogs, setAuditLogs] = useState<AgentAuditLog[]>([]);
  const [memoryOff, setMemoryOff] = useState<string[]>(() => loadMemoryOff());
  const scrollRef = useRef<HTMLElement | null>(null);
  const seqRef = useRef(0);
  const previousPatrolWorkRef = useRef<{
    userId: string;
    taskIds: Set<string>;
    reminderIds: Set<string>;
  } | null>(null);

  const campusOf = (campusId: string) => campuses.find((item) => item.id === campusId);

  const activeEvents = useMemo(
    () =>
      sortEvents(
        visibleEvents.filter((event) => ACTIVE_STATUSES.includes(event.status)),
      ),
    [visibleEvents],
  );
  const pendingConfirmCount = activeEvents.filter(
    (event) => event.status === 'pending' || event.status === 'observing',
  ).length;
  const topEvent = activeEvents[0];

  const member = useMemo(() => {
    if (!isPatrol) return undefined;
    return (
      patrolMembers.find((item) => item.id === currentUser?.patrolMemberId) ??
      patrolMembers.find((item) => item.online) ??
      patrolMembers[0]
    );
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
    if (isPatrol && tab === 'tasks') navigate('/mobile?tab=pending', { replace: true });
  }, [isPatrol, tab, navigate]);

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

  useEffect(() => {
    if (!currentUser || !isPatrol || !member) {
      previousPatrolWorkRef.current = null;
      return;
    }

    const currentReminders = (state.guardReminders ?? []).filter(
      (item) => item.guardName === member.name && item.status === 'reminded',
    );
    const taskIds = new Set(myTasks.map((task) => task.id));
    const reminderIds = new Set(currentReminders.map((item) => item.id));
    const previous = previousPatrolWorkRef.current;

    if (previous?.userId === currentUser.id && tab !== 'today') {
      const newReminder = currentReminders.find((item) => !previous.reminderIds.has(item.id));
      const newTask = myTasks.find((task) => !previous.taskIds.has(task.id));

      if (newReminder) {
        toast.info('安盾提醒你', {
          description: `${newReminder.buildingName} · ${newReminder.areaName}有一条在岗提醒。`,
          duration: 8000,
        });
      } else if (newTask) {
        toast.info('安盾提醒你', {
          description: `有一项新任务：${newTask.title}。打开“今天”查看。`,
          duration: 8000,
        });
      }
    }

    previousPatrolWorkRef.current = {
      userId: currentUser.id,
      taskIds,
      reminderIds,
    };
  }, [currentUser?.id, isPatrol, member, myTasks, state.guardReminders, tab]);

  if (!currentUser) return null;
  // 巡逻员的「待办」统一由移动端任务页承载，这里不渲染旧版待办列表
  if (isPatrol && tab === 'tasks') return null;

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
        ? '建议现在打开任务页，点「开始处理」，到场后点「到场打卡」，做完拍照回传。'
        : '保持手机畅通，值班室派单后会第一时间出现在这里。'
    : topEvent
      ? topEvent.level === 'L3'
        ? topEvent.status === 'dispatched'
          ? `点「看现场」盯住处置进度${topEvent.broadcastSent ? '' : '，还没播报广播，可以先播报疏散词'}。`
          : '先点「看现场」核对画面，然后确认并派给最近的在线保安。'
        : '先看现场确认是否真实，再决定派单、转现场或标记误报。'
      : '没有需要马上处理的告警，有变化我会主动提醒你。';

  const patrolAgentMessage = activeReminder
    ? activeReminder.status === 'reminded'
      ? `这边有一条在岗提醒，地点在${activeReminder.buildingName} · ${activeReminder.areaName}。如果你正在岗位上，点“我在岗”；觉得提醒不对，去待办里说明原因。`
      : '你已经说明了情况，队长正在核实。可以去待办看进度。'
    : topTask
      ? topTask.status === 'pending'
        ? `先处理“${topTask.title}”。到${topTask.location}后，按页面提示一步步做。`
        : topTask.status === 'accepted'
          ? `你已经开始处理“${topTask.title}”。到现场后点“到场打卡”。`
          : `你已经到现场处理“${topTask.title}”。处理好后拍照或写下情况，再点“确认做完了”。`
      : '现在没有要处理的任务。新任务来了，我会主动提醒你。';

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
  const memoryFacts = buildMemoryFacts(todayInput);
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

  const toolSummary = getAgentToolSummary(role);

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

  const handlePrimaryAction = () => {
    if (!topEvent) return;
    const target = selectNearestPatrol(topEvent, patrolMembers);
    if (!target) return;
    const action: AgentPendingAction = {
      id: `ACT-${Date.now()}`,
      kind: 'confirm_dispatch',
      tool: 'dispatch_event',
      title: '确认并派单',
      description: `${topEvent.buildingName} · ${TYPE_LABELS[topEvent.type]} → ${target.name}`,
      confirmLabel: '确认派单',
      eventId: topEvent.id,
      patrolId: target.id,
      patrolName: target.name,
    };
    const result = executeAgentPendingAction(action, agentContext, agentHandlers);
    setAuditLogs(loadAgentAuditLogs());
    if (result.ok) {
      toast.success(`已派给 ${target.name}`, {
        description: `${topEvent.buildingName} · ${topEvent.areaName}`,
      });
    } else {
      toast.error(result.message);
    }
  };

  const handleBroadcast = () => {
    if (!topEvent) return;
    const action: AgentPendingAction = {
      id: `ACT-${Date.now()}`,
      kind: 'broadcast',
      tool: 'broadcast_event',
      title: '播报疏散广播',
      description: `${topEvent.buildingName} · ${topEvent.areaName}`,
      confirmLabel: '确认播报',
      eventId: topEvent.id,
    };
    const result = executeAgentPendingAction(action, agentContext, agentHandlers);
    setAuditLogs(loadAgentAuditLogs());
    if (result.ok) {
      toast.success('已播报预置疏散广播');
    } else {
      toast.error(result.message);
    }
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

  const toggleMemory = (id: string) => {
    setMemoryOff((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      try {
        window.localStorage.setItem(MEMORY_OFF_KEY, JSON.stringify(next));
      } catch {
        // 忽略本地存储错误
      }
      return next;
    });
  };

  const resetMemory = () => {
    setMemoryOff([]);
    try {
      window.localStorage.removeItem(MEMORY_OFF_KEY);
    } catch {
      // 忽略本地存储错误
    }
    toast.success('已恢复全部本地记忆');
  };

  const quickPrompts = isPatrol
    ? ['今天有哪些任务？', '生成我的值守日报', '我到了', '现场情况怎么上报？', '打给值班室']
    : isOps
      ? ['今天哪个校区风险最高？', '生成跨校区日报', '今天误报情况怎么样？', '还有哪些待确认告警？']
      : ['为什么判为 L3？', '生成今日安全日报', '派最近的保安去现场', '播报疏散广播', '今天还有哪些待处理？'];

  const tabMeta = ALL_TABS.find((item) => item.id === tab) ?? ALL_TABS[0];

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
        <h2 className="mt-3 text-[20px] font-semibold leading-snug">
          {TYPE_PLAIN[activeReminder.type]}
        </h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <MapPin className="size-4 shrink-0" />
          {activeReminder.buildingName} · {activeReminder.areaName}
        </p>
        <div className="mt-3 rounded-2xl bg-[#E6EEF8] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#172736]">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#172736]">
            <span className="font-medium">建议：</span>
            {topAdvice}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            className="h-12 rounded-2xl text-[15px]"
            onClick={() => {
              guardRespond(activeReminder.id);
              toast.success('已确认在岗，提醒关闭，不计考核');
            }}
          >
            {activeReminder.status === 'reminded' ? '我在岗' : '查看异议'}
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-2xl text-[15px]">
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
        <h2 className="mt-3 text-[20px] font-semibold leading-snug">{topTask.title}</h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
          <MapPin className="size-4 shrink-0" />
          {campusLabel} · {topTask.location}
        </p>
        <div className="mt-3 rounded-2xl bg-[#E6EEF8] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#172736]">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#172736]">
            <span className="font-medium">建议：</span>
            {topAdvice}
          </p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button asChild className="h-12 rounded-2xl text-[15px]">
            <Link to={`/mobile?tab=${topTask.status === 'pending' ? 'pending' : 'active'}`}>
              {topTask.status === 'pending' ? '去处理任务' : '继续处理'}
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-12 rounded-2xl text-[15px]">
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
        <h2 className="mt-3 text-[20px] font-semibold leading-snug">今天的任务都做完了</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
          值班室派了新任务，我会第一时间在这里提醒你。
        </p>
        <div className="mt-3 rounded-2xl bg-[#E6EEF8] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 建议
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#172736]">{topAdvice}</p>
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
      <h2 className="mt-3 text-[20px] font-semibold leading-snug">
        {topEvent.buildingName} · {TYPE_LABELS[topEvent.type]}事件
      </h2>
      <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
        <MapPin className="size-4 shrink-0" />
        {campusOf(topEvent.campusId)?.shortName ?? ''} {topEvent.buildingName}{' '}
        {topEvent.floor} {topEvent.areaName}
      </p>
      <div className="mt-3 rounded-2xl bg-[#E6EEF8] p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
          <Sparkles className="size-3.5" /> 为什么现在提醒你
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#172736]">{brief.whyPrimary}</p>
        <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#172736]">
          <span className="font-medium">建议：</span>
          {topAdvice}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button asChild className="h-12 rounded-2xl text-[15px]">
          <Link to={`/alerts/${topEvent.id}`}>看现场</Link>
        </Button>
        {isSafety && !topEvent.assigneeId ? (
          <Button
            variant="outline"
            className="h-12 rounded-2xl text-[15px]"
            onClick={handlePrimaryAction}
          >
            确认并派单
          </Button>
        ) : isSafety && !topEvent.broadcastSent && topEvent.broadcastText ? (
          <Button
            variant="outline"
            className="h-12 rounded-2xl text-[15px]"
            onClick={handleBroadcast}
          >
            <Volume2 className="size-4" /> 播报广播
          </Button>
        ) : (
          <Button asChild variant="outline" className="h-12 rounded-2xl text-[15px]">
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
      <h2 className="mt-3 text-[20px] font-semibold leading-snug">一切平稳</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
        没有需要马上处理的告警，我会继续替你盯着，有变化会主动提醒。
      </p>
    </>
  );

  const speakBrief = () => {
    const text = patrolAgentMessage;
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'zh-CN';
        utterance.rate = 0.9;
        window.speechSynthesis.speak(utterance);
        toast.success('安盾正在念给你听');
        return;
      }
    } catch {
      // 不支持语音时退回到文字提示
    }
    toast.info(brief.headline);
  };

  const switchToPc = (): void => {
    if (isEmbedded) {
      window.parent.postMessage(
        { type: 'cs-switch-to-pc', path: ROLE_HOME[role] },
        window.location.origin,
      );
    } else {
      setMode('pc');
      navigate(ROLE_HOME[role]);
    }
  };

  const headerEyebrow =
    tab === 'today'
      ? `安盾 · ${isPatrol ? '值守助手' : isOps ? '区域安全助手' : '校园安全助手'} · ${campusLabel}`
      : tab === 'memories'
        ? '安盾 · 长期记忆'
        : tab === 'tasks'
          ? isPatrol
            ? '安盾 · 今日待办'
            : '安盾 · 校园安全'
          : tab === 'campuses'
            ? '安盾 · 区域安全'
            : tab === 'reports'
              ? '安盾 · 自动报告'
              : '安盾 · 值守助手';

  const headerTitle =
    tab === 'today'
      ? `${greeting}，${currentUser.name}`
      : tab === 'memories'
        ? '安盾记得的事'
        : tab === 'me'
          ? '我的'
          : tab === 'tasks'
            ? isPatrol
              ? '待办'
              : '告警待办'
            : tabMeta.title;

  const headerSub =
    tab === 'today'
      ? isPatrol
        ? `${dateLabel} · 有事我会主动告诉你`
        : isOps
          ? `${brief.periodLabel} · 跨校区异常和周报我先替你看一遍`
          : `${brief.periodLabel} · 只把需要你决定的事放最前面`
      : tab === 'memories'
        ? '来自你的角色、班次和最近处理的事'
        : tab === 'me'
          ? '账号、记忆与演示设置'
          : tabMeta.subtitle;

  const auditTodayCount = auditLogs.filter((log) => {
    const t = new Date(log.at);
    const n = new Date(now);
    return (
      t.getFullYear() === n.getFullYear() &&
      t.getMonth() === n.getMonth() &&
      t.getDate() === n.getDate()
    );
  }).length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F2F4F1] text-[#10202F]">
      {tab === 'chat' ? (
        <header className="flex shrink-0 items-center gap-[11px] px-5 pt-4">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-[#124A86] text-white">
            <Sparkles className="size-5" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <h1 className="text-[17px] font-semibold leading-tight">安盾</h1>
            <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[#55677A]">
              <i className="block size-1.5 rounded-full bg-[#2E9E6B]" />
              值守助手 · 在线
            </p>
          </div>
        </header>
      ) : (
        <header className="flex shrink-0 items-start justify-between gap-2.5 px-5 pt-4">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[12px] font-medium text-[#55677A]">
              <span className="size-1.5 shrink-0 rounded-full bg-[#124A86]" />
              <span className="truncate">{headerEyebrow}</span>
            </div>
            <h1 className="mt-1 text-[26px] font-bold leading-tight tracking-[-0.02em]">
              {headerTitle}
            </h1>
            <p className="mt-1 text-[13px] text-[#55677A]">{headerSub}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-1">
            {!isPatrol ? (
              <button
                type="button"
                onClick={() => setTab('chat')}
                className="inline-flex h-9 items-center gap-1 rounded-full border border-[#0f1f2e14] bg-white px-3 text-[12px] font-semibold text-[#124A86] transition-colors active:bg-[#E6EEF8]"
              >
                <MessageCircle className="size-3.5" /> 问安盾
              </button>
            ) : null}
            <span className="flex size-[42px] items-center justify-center rounded-full bg-[#124A86] text-[16px] font-semibold text-white">
              {currentUser.name.slice(0, 1)}
            </span>
          </div>
        </header>
      )}

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-1">
        {tab === 'today' && isPatrol ? (
          <div>
            <section className="mt-5 rounded-[24px] border border-[#0f1f2e14] bg-white p-[18px] shadow-[0_18px_36px_-28px_rgba(18,74,134,.35)]">
              <div className="flex items-center gap-2.5">
                <span className="flex size-[38px] shrink-0 items-center justify-center rounded-[13px] bg-[#124A86] text-white">
                  <Sparkles className="size-[19px]" strokeWidth={1.9} />
                </span>
                <span className="text-[15px] font-bold">安盾</span>
                {activeReminder ? (
                  <span
                    className={cn(
                      'rounded-full border px-2 py-[3px] text-[12px] font-semibold leading-tight',
                      activeReminder.status === 'reminded'
                        ? 'border-[#F4D6B4] bg-[#FFF6EA] text-[#A8561A]'
                        : 'border-[#C9D8EA] bg-[#F4F8FC] text-[#124A86]',
                    )}
                  >
                    {activeReminder.status === 'reminded' ? '在岗提醒' : '已申请异议'}
                  </span>
                ) : topTask ? (
                  <span className="rounded-full border border-[#F4D6B4] bg-[#FFF6EA] px-2 py-[3px] text-[12px] font-semibold leading-none text-[#A8561A]">
                    {topTask.status === 'pending' ? '新任务待处理' : '任务进行中'}
                  </span>
                ) : (
                  <span className="rounded-full border border-[#C4E3D3] bg-[#EAF5EF] px-2 py-[3px] text-[12px] font-semibold leading-none text-[#1B8055]">
                    当前无待办
                  </span>
                )}
                <span className="tnum ml-auto text-[12px] text-[#8494A3]">
                  {activeReminder
                    ? clockOf(activeReminder.createdAt)
                    : topTask
                      ? clockOf(topTask.createdAt)
                      : timeLabel}
                </span>
              </div>

              {activeReminder ? (
                <>
                  <h2 className="mt-4 text-[22px] font-bold leading-[1.3] tracking-[-0.015em]">
                    {activeReminder.status === 'reminded'
                      ? '这边有一条在岗提醒。'
                      : '你的异议正在等队长核实。'}
                  </h2>
                  <p className="mt-2.5 flex items-center gap-1.5 text-[15px] text-[#2c3f52]">
                    <MapPin className="size-[17px] shrink-0 text-[#55677A]" strokeWidth={1.9} />
                    {activeReminder.buildingName} · {activeReminder.areaName}
                  </p>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#55677A]">
                    {activeReminder.status === 'reminded'
                      ? '如果你正在岗位上，点「我在岗」；觉得提醒不对，去待办里说明原因。'
                      : '你已经说明了情况，队长正在核实。可以去待办看进度。'}
                  </p>
                  {activeReminder.status === 'reminded' &&
                  remainText(activeReminder.appealDeadline, now) ? (
                    <span className="tnum mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#F4D6B4] bg-[#FFF6EA] px-2.5 py-1.5 text-[12.5px] font-semibold leading-none text-[#A8561A]">
                      <Clock3 className="size-3.5" strokeWidth={2} />
                      还剩 {remainText(activeReminder.appealDeadline, now)} 可申请异议
                    </span>
                  ) : null}
                  <div className="mt-4 grid grid-cols-[1.25fr_1fr] gap-2.5">
                    {activeReminder.status === 'reminded' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            guardRespond(activeReminder.id);
                            toast.success('已确认在岗，提醒关闭，不计考核');
                          }}
                          className="flex h-12 items-center justify-center gap-1.5 rounded-[15px] bg-[#124A86] text-[16px] font-semibold tracking-[0.01em] text-white transition-colors active:bg-[#0B3A6B]"
                        >
                          <CheckCircle2 className="size-[18px]" strokeWidth={2.3} /> 我在岗
                        </button>
                        <Link
                          to="/mobile?tab=active"
                          className="flex h-12 items-center justify-center rounded-[15px] border border-[#0f1f2e24] bg-white text-[16px] font-semibold tracking-[0.01em] text-[#10202F] transition-colors active:bg-[#F4F8FC]"
                        >
                          去待办看看
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link
                          to="/mobile?tab=active"
                          className="flex h-12 items-center justify-center rounded-[15px] bg-[#124A86] text-[16px] font-semibold tracking-[0.01em] text-white transition-colors active:bg-[#0B3A6B]"
                        >
                          查看进度
                        </Link>
                        <Link
                          to="/mobile?tab=active"
                          className="flex h-12 items-center justify-center rounded-[15px] border border-[#0f1f2e24] bg-white text-[16px] font-semibold tracking-[0.01em] text-[#10202F] transition-colors active:bg-[#F4F8FC]"
                        >
                          去待办看看
                        </Link>
                      </>
                    )}
                  </div>
                </>
              ) : topTask ? (
                <>
                  <h2 className="mt-4 text-[22px] font-bold leading-[1.3] tracking-[-0.015em]">
                    {topTask.title}
                  </h2>
                  <p className="mt-2.5 flex items-center gap-1.5 text-[15px] text-[#2c3f52]">
                    <MapPin className="size-[17px] shrink-0 text-[#55677A]" strokeWidth={1.9} />
                    {campusLabel} · {topTask.location}
                  </p>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#55677A]">
                    {topTask.status === 'pending'
                      ? '点「去处理」查看现场指引。'
                      : topTask.status === 'accepted'
                        ? '到现场后点「到场打卡」。'
                        : '处理好后拍照或写下情况，再点「做完了」。'}
                  </p>
                  <div className="mt-4 grid grid-cols-[1.25fr_1fr] gap-2.5">
                    <Link
                      to={`/mobile?tab=${topTask.status === 'pending' ? 'pending' : 'active'}`}
                      className="flex h-12 items-center justify-center rounded-[15px] bg-[#124A86] text-[16px] font-semibold tracking-[0.01em] text-white transition-colors active:bg-[#0B3A6B]"
                    >
                      {topTask.status === 'pending' ? '去处理' : '继续处理'}
                    </Link>
                    <a
                      href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}
                      className="flex h-12 items-center justify-center gap-1.5 rounded-[15px] border border-[#0f1f2e24] bg-white text-[16px] font-semibold tracking-[0.01em] text-[#10202F] transition-colors active:bg-[#F4F8FC]"
                    >
                      <Phone className="size-4" strokeWidth={1.9} /> 打给值班室
                    </a>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="mt-4 text-[22px] font-bold leading-[1.3] tracking-[-0.015em]">
                    今天的任务都做完了
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#55677A]">
                    值班室派了新任务，我会第一时间在这里提醒你。{topAdvice}
                  </p>
                </>
              )}
            </section>

            {(() => {
              const nextTask = activeReminder ? topTask : openTasks[1];
              if (!nextTask) return null;
              return (
                <>
                  <div className="mt-7 flex items-baseline justify-between px-0.5">
                    <b className="text-[14px] font-semibold">接下来</b>
                    <span className="text-[12px] text-[#8494A3]">
                      今天还有 {openTasks.length} 件
                    </span>
                  </div>
                  <Link
                    to={`/mobile?tab=${nextTask.status === 'pending' ? 'pending' : 'active'}`}
                    className="mt-2.5 flex items-center gap-3 rounded-[20px] border border-[#0f1f2e14] bg-white px-3.5 py-[13px] transition-colors active:bg-[#F4F8FC]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-[#E6EEF8] text-[#124A86]">
                      <ClipboardList className="size-[19px]" strokeWidth={1.9} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate text-[16px] font-semibold leading-snug">
                        {nextTask.title}
                      </b>
                      <span className="mt-1 block truncate text-[13px] text-[#55677A]">
                        {nextTask.kind === 'alarm' ? '告警处置' : '日常巡检'} ·{' '}
                        {clockOf(nextTask.createdAt)} 派给你
                      </span>
                    </span>
                    <ChevronRight className="size-[18px] shrink-0 text-[#8494A3]" strokeWidth={2} />
                  </Link>
                </>
              );
            })()}

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={speakBrief}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#0f1f2e24] bg-white px-[17px] text-[15px] font-semibold text-[#10202F] transition-colors active:bg-[#F4F8FC]"
              >
                <Volume2 className="size-[18px] text-[#124A86]" strokeWidth={1.9} /> 听一遍
              </button>
              <a
                href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[#0f1f2e24] bg-white px-[17px] text-[15px] font-semibold text-[#10202F] transition-colors active:bg-[#F4F8FC]"
              >
                <Phone className="size-[17px] text-[#124A86]" strokeWidth={1.9} /> 打给值班室
              </a>
            </div>
          </div>
        ) : null}

        {tab === 'today' && !isPatrol ? (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary/50" />
                  <span className="relative inline-flex size-2 rounded-full bg-primary" />
                </span>
                {brief.periodLabel} · {brief.generatedLabel}
              </span>
              <span>{isOps ? '异常先提醒 · 周报自动生成' : '异常先提醒 · 日报自动生成'}</span>
            </div>

            <section>
              <div className="mb-2 flex items-end justify-between px-0.5">
                <h2 className="text-[18px] font-semibold">需要你现在决定</h2>
                <span className="text-[12px] text-muted-foreground">
                  {topEvent ? (isOps ? '先看风险最高的校区' : '先处理这一件') : '当前无异常'}
                </span>
              </div>
              <div className="rounded-3xl border border-border bg-white p-4 shadow-[0_10px_30px_-18px_rgba(14,107,99,0.35)]">
                {primaryCard}
              </div>
            </section>

            <section>
              <div className="mb-2 flex items-end justify-between px-0.5">
                <h2 className="text-[17px] font-semibold">报告已经替你写好</h2>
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
                  tag={dailyReport.status === 'auto' ? '已自动生成' : '实时草稿'}
                  onOpen={() => setReportKind('daily')}
                  onCopy={() => void copyText(dailyReport.fullText, '日报已复制')}
                />
                <ReportPreviewCard
                  report={weeklyReport}
                  tag="自动生成"
                  onOpen={() => setReportKind('weekly')}
                  onCopy={() => void copyText(weeklyReport.fullText, '周报已复制')}
                />
              </div>
            </section>

            {isOps ? (
              <section>
                <div className="mb-2 flex items-end justify-between px-0.5">
                  <h2 className="text-[17px] font-semibold">各校区风险</h2>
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
                      className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3"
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
                <h2 className="text-[17px] font-semibold">安盾正在盯着</h2>
                <span className="text-[12px] text-muted-foreground">有变化主动喊你</span>
              </div>
              <div className="rounded-3xl border border-border bg-white p-2">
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
                  已替你：{brief.agentDid.slice(0, 2).join(' · ')}
                </p>
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'chat' ? (
          <div className="flex flex-col gap-4 pb-2 pt-5">
            {messages.length === 0 && !thinking ? (
              <div className="flex items-start gap-[9px]">
                <span className="mt-0.5 flex size-[30px] shrink-0 items-center justify-center rounded-[10px] bg-[#E6EEF8] text-[#124A86]">
                  <Sparkles className="size-4" strokeWidth={1.9} />
                </span>
                <div className="rounded-[7px_20px_20px_20px] border border-[#0f1f2e14] bg-white px-[15px] py-3 text-[15px] leading-[1.65] text-[#1c2c3c]">
                  我是安盾，你的随身安全助手。可以直接问我今天的风险、任务和日报；也可以让我派单、播报广播或确认任务——写操作都会先给你「待确认动作」卡，确认后才执行。
                </div>
              </div>
            ) : null}

            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[84%] whitespace-pre-line rounded-[20px_20px_7px_20px] bg-[#124A86] px-[15px] py-[11px] text-[15px] leading-[1.55] text-white">
                    {message.content}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-[9px]">
                  <span className="mt-0.5 flex size-[30px] shrink-0 items-center justify-center rounded-[10px] bg-[#E6EEF8] text-[#124A86]">
                    <Sparkles className="size-4" strokeWidth={1.9} />
                  </span>
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="max-w-[92%] whitespace-pre-line rounded-[7px_20px_20px_20px] border border-[#0f1f2e14] bg-white px-[15px] py-3 text-[15px] leading-[1.65] text-[#1c2c3c]">
                      {message.content}
                      {message.sources?.length ? (
                        <div className="mt-2.5 border-t border-[#0f1f2e14] pt-2.5 text-[12px] leading-relaxed text-[#8494A3]">
                          依据：{message.sources.join(' · ')}
                        </div>
                      ) : null}
                    </div>
                    {message.pendingAction ? (
                      <div className="rounded-[20px] border border-[#124A8629] bg-[#F4F8FC] px-[15px] py-3.5">
                        <p className="flex items-center gap-1.5 text-[12px] font-bold tracking-[0.02em] text-[#124A86]">
                          <ShieldCheck className="size-[15px]" strokeWidth={2} /> 待确认动作
                          <span className="ml-auto rounded-full border border-[#F4D6B4] bg-white px-2 py-0.5 text-[11px] font-semibold leading-tight text-[#A8561A]">
                            写操作
                          </span>
                        </p>
                        <b className="mt-2 block text-[16px] font-semibold leading-snug">
                          {message.pendingAction.title}
                        </b>
                        <p className="mt-1 text-[13.5px] leading-[1.55] text-[#55677A]">
                          {message.pendingAction.description}
                        </p>
                        <div className="mt-3.5 grid grid-cols-[1fr_1.5fr] gap-2.5">
                          <button
                            type="button"
                            onClick={() => cancelPendingAction(message.id)}
                            className="h-[46px] rounded-[14px] border border-[#0f1f2e24] bg-white text-[15px] font-semibold text-[#10202F] active:bg-[#F4F8FC]"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => confirmPendingAction(message.id)}
                            className="h-[46px] rounded-[14px] bg-[#124A86] text-[15px] font-semibold text-white active:bg-[#0B3A6B]"
                          >
                            {message.pendingAction.confirmLabel}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ),
            )}

            {thinking ? (
              <div className="flex items-start gap-[9px]">
                <span className="mt-0.5 flex size-[30px] shrink-0 items-center justify-center rounded-[10px] bg-[#E6EEF8] text-[#124A86]">
                  <Sparkles className="size-4" strokeWidth={1.9} />
                </span>
                <div className="rounded-[7px_20px_20px_20px] border border-[#0f1f2e14] bg-white px-[15px] py-3 text-[14px] text-[#55677A]">
                  正在查看当前数据…
                </div>
              </div>
            ) : null}

            <div className="mt-2">
              <p className="text-[12.5px] font-medium text-[#8494A3]">接着可以问</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    disabled={thinking}
                    className="rounded-full border border-[#0f1f2e14] bg-white px-[13px] py-2.5 text-left text-[13px] font-medium leading-tight text-[#2C455C] transition-colors active:bg-[#E6EEF8] disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'tasks' && isPatrol ? (
          <div className="space-y-4">
            {activeReminder ? (
              <section className="rounded-3xl border-2 border-status-l2/50 bg-white p-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-status-l2/10 px-3 py-1.5 text-[14px] font-semibold text-status-l2">
                  <Activity className="size-4" /> 在岗提醒
                </span>
                <p className="mt-2.5 text-[21px] font-bold leading-snug">
                  {TYPE_PLAIN[activeReminder.type]}
                </p>
                <p className="mt-1.5 flex items-center gap-2 text-[16px] text-[#172736]">
                  <MapPin className="size-4 shrink-0" />
                  {activeReminder.buildingName} · {activeReminder.areaName}
                </p>
                {activeReminder.status === 'reminded' ? (
                  <Button
                    className="mt-3 h-14 w-full rounded-2xl text-[18px] font-semibold"
                    onClick={() => {
                      guardRespond(activeReminder.id);
                      toast.success('已确认在岗，提醒关闭，不计考核');
                    }}
                  >
                    我在岗
                  </Button>
                ) : (
                  <p className="mt-3 rounded-2xl bg-[#E6EEF8] p-3 text-[15px] text-[#172736]">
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
                <section key={task.id} className="rounded-3xl border border-border bg-white p-4">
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
                  <p className="mt-2.5 text-[20px] font-semibold leading-snug">{task.title}</p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[16px] text-[#172736]">
                    <MapPin className="size-4 shrink-0" />
                    {task.location}
                  </p>
                  <Button asChild className="mt-3 h-14 w-full rounded-2xl text-[18px] font-semibold">
                    <Link to={`/mobile?tab=${task.status === 'pending' ? 'pending' : 'active'}`}>
                      {task.status === 'pending' ? '去处理' : '继续处理'}
                    </Link>
                  </Button>
                </section>
              ))
            ) : (
              <section className="rounded-3xl border border-status-online/35 bg-white p-5 text-center">
                <CheckCircle2 className="mx-auto size-9 text-status-online" />
                <p className="mt-2 text-[20px] font-bold">今天没有待办</p>
                <p className="mt-1 text-[16px] text-muted-foreground">新任务来了我会提醒你</p>
              </section>
            )}

            <Button asChild variant="outline" className="h-14 w-full rounded-2xl text-[17px]">
              <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                <Phone className="size-5" /> 打给值班室
              </a>
            </Button>
          </div>
        ) : null}

        {tab === 'tasks' && isSafety ? (
          <div className="space-y-5">
            <section className="rounded-3xl border border-border bg-white p-4">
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

            {pendingActions.length > 0 ? (
              <section>
                <div className="flex items-center justify-between">
                  <h3 className="text-[15px] font-semibold">待你确认</h3>
                  <span className="rounded-full bg-status-l2/10 px-2 py-0.5 text-[11px] font-medium text-status-l2">
                    {pendingActions.length} 个动作
                  </span>
                </div>
                <div className="mt-2 space-y-2">
                  {pendingActions.map((message) => (
                    <div
                      key={message.id}
                      className="rounded-2xl border border-primary/25 bg-white p-3.5"
                    >
                      <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                        <ShieldCheck className="size-3.5" /> 待确认动作 ·{' '}
                        {message.pendingAction?.title}
                      </p>
                      <p className="mt-1.5 text-[14px] leading-relaxed text-[#172736]">
                        {message.pendingAction?.description}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <Button
                          size="sm"
                          className="h-9 flex-1 rounded-xl text-[14px]"
                          onClick={() => confirmPendingAction(message.id)}
                        >
                          {message.pendingAction?.confirmLabel}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-9 flex-1 rounded-xl text-[14px]"
                          onClick={() => cancelPendingAction(message.id)}
                        >
                          取消
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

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
                      className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#E6EEF8] text-primary">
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
                  <p className="rounded-2xl border border-border bg-white px-3.5 py-4 text-[14px] text-muted-foreground">
                    当前没有活跃告警。
                  </p>
                )}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'campuses' && isOps ? (
          <div className="space-y-4">
            <section className="rounded-3xl border border-border bg-white p-4">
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
              <section key={row.campus.id} className="rounded-3xl border border-border bg-white p-4">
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
                  <div className="rounded-xl bg-[#F7F9FC] px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">{row.activeCount}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">活跃告警</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">{row.offlineDevices}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">离线设备</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F9FC] px-2.5 py-2">
                    <p className="text-[17px] font-semibold tnum">
                      {row.onlineDuty}/{row.totalDuty}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">值班在线</p>
                  </div>
                </div>
                {row.topEvent ? (
                  <p className="mt-3 rounded-xl bg-status-l3/5 px-3 py-2 text-[13px] leading-relaxed text-[#172736]">
                    当前重点：{row.topEvent.level} {row.topEvent.buildingName}{' '}
                    {TYPE_LABELS[row.topEvent.type]}（{STATUS_LABELS[row.topEvent.status]}）
                  </p>
                ) : null}
                <Button asChild variant="outline" className="mt-3 h-10 w-full rounded-xl text-[14px]">
                  <Link to="/alerts">看该校告警</Link>
                </Button>
              </section>
            ))}
          </div>
        ) : null}

        {tab === 'reports' && !isPatrol ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-primary/[0.06] p-3.5 text-[13px] leading-relaxed text-[#172736]">
              日报每天 20:30 自动生成，周报每周一 07:30 自动汇总。你只需要看重点、复制转发，不用自己写。
            </div>
            <ReportPreviewCard
              report={dailyReport}
              tag={dailyReport.status === 'auto' ? '已自动生成' : '实时草稿'}
              onOpen={() => setReportKind('daily')}
              onCopy={() => void copyText(dailyReport.fullText, '日报已复制')}
            />
            <ReportPreviewCard
              report={weeklyReport}
              tag="自动生成"
              onOpen={() => setReportKind('weekly')}
              onCopy={() => void copyText(weeklyReport.fullText, '周报已复制')}
            />
          </div>
        ) : null}

        {tab === 'memories' ? (
          <div>
            <p className="mt-3.5 text-[13.5px] leading-[1.65] text-[#55677A]">
              每条都能关掉，关掉后简报和对话就不再使用；只存在当前浏览器，不记录视频、人脸和健康档案。
            </p>
            <div className="mt-5 rounded-[22px] border border-[#0f1f2e14] bg-white px-4">
              {memoryFacts.map((fact, index) => {
                const enabled = !memoryOff.includes(fact.id);
                return (
                  <div
                    key={fact.id}
                    className={cn(
                      'flex items-center gap-3 py-[15px]',
                      index > 0 && 'border-t border-[#0f1f2e14]',
                      !enabled && 'opacity-55',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold leading-[1.45] break-words text-[#182a3a]">
                        {enabled ? fact.value : '已忘掉'}
                      </p>
                      <p className="mt-1 text-[12px] leading-[1.4] text-[#8494A3]">
                        {fact.category} · {fact.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={`${enabled ? '忘掉' : '记住'}：${fact.title}`}
                      onClick={() => toggleMemory(fact.id)}
                      className={cn(
                        'relative h-7 w-[46px] shrink-0 rounded-full transition-colors',
                        enabled ? 'bg-[#124A86]' : 'bg-[#D3DBE4]',
                      )}
                    >
                      <span
                        className={cn(
                          'absolute top-[3px] block size-[22px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,.18)] transition-all',
                          enabled ? 'right-[3px]' : 'left-[3px]',
                        )}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between px-1 text-[12.5px] text-[#8494A3]">
              <span className="tnum">
                已记住 {memoryFacts.length - memoryOff.length} / {memoryFacts.length} 条
              </span>
              {memoryOff.length > 0 ? (
                <button
                  type="button"
                  onClick={resetMemory}
                  className="inline-flex items-center gap-1 font-semibold text-[#124A86]"
                >
                  <RotateCcw className="size-[13px]" strokeWidth={2} />
                  恢复全部记忆
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === 'me' ? (
          <div>
            <section className="mt-5 rounded-[22px] border border-[#0f1f2e14] bg-white p-4">
              <div className="flex items-center gap-[13px]">
                <span className="flex size-[54px] shrink-0 items-center justify-center rounded-[18px] bg-[#124A86] text-[20px] font-semibold text-white">
                  {currentUser.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <b className="block text-[19px] font-bold tracking-[-0.01em]">
                    {currentUser.name}
                  </b>
                  <span className="mt-0.5 block truncate text-[13px] text-[#55677A]">
                    {roleLabel} · {campusLabel}
                    {isPatrol && member?.phone ? ` · ${member.phone}` : ''}
                  </span>
                </div>
              </div>
              <div className="mt-3.5 border-t border-[#0f1f2e14] pt-3 text-[13px] leading-[1.65] text-[#55677A]">
                <b className="mb-1 block text-[11.5px] font-semibold tracking-[0.04em] text-[#8494A3]">
                  安盾怎么工作
                </b>
                按「{roleLabel}」策略工作：早晚报 + 日报{isOps ? ' + 周报' : ''}
                ，记忆只存在本地，写操作必须你确认。
              </div>
            </section>

            <div className="mt-6 px-1 text-[12.5px] font-medium text-[#8494A3]">设置</div>
            <div className="mt-2 rounded-[22px] border border-[#0f1f2e14] bg-white px-4">
              <button
                type="button"
                onClick={() => setTab('memories')}
                className="flex w-full items-center gap-3 border-b border-[#0f1f2e14] py-[15px] text-left text-[15.5px] font-medium"
              >
                安盾记住的事
                <span className="tnum ml-auto text-[13px] font-normal text-[#8494A3]">
                  {memoryFacts.length - memoryOff.length} 条
                </span>
                <ChevronRight className="size-[17px] shrink-0 text-[#B7C2CC]" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuditLogs(loadAgentAuditLogs());
                  setAuditOpen(true);
                }}
                className="flex w-full items-center gap-3 border-b border-[#0f1f2e14] py-[15px] text-left text-[15.5px] font-medium"
              >
                执行记录
                <span className="tnum ml-auto text-[13px] font-normal text-[#8494A3]">
                  今天 {auditTodayCount} 次
                </span>
                <ChevronRight className="size-[17px] shrink-0 text-[#B7C2CC]" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => setRoleOpen(true)}
                className="flex w-full items-center gap-3 border-b border-[#0f1f2e14] py-[15px] text-left text-[15.5px] font-medium"
              >
                切换角色
                <span className="ml-auto text-[13px] font-normal text-[#8494A3]">演示用</span>
                <ChevronRight className="size-[17px] shrink-0 text-[#B7C2CC]" strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={switchToPc}
                className="flex w-full items-center gap-3 py-[15px] text-left text-[15.5px] font-medium"
              >
                切换到 PC 看板
                <ChevronRight className="ml-auto size-[17px] shrink-0 text-[#B7C2CC]" strokeWidth={2} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="mx-auto mt-5 flex items-center gap-1.5 px-3 py-2 text-[14px] font-medium text-[#A44A34]"
            >
              <LogOut className="size-[15px]" strokeWidth={2} /> 退出登录
            </button>
          </div>
        ) : null}
      </main>

      {tab === 'chat' ? (
        <div className="shrink-0 px-4 pb-3.5">
          <div className="flex items-center gap-2 rounded-[26px] border border-[#0f1f2e14] bg-white p-[6px_6px_6px_7px] shadow-[0_10px_26px_-18px_rgba(16,31,46,.35)]">
            <button
              type="button"
              aria-label="语音输入"
              className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-[#E6EEF8] text-[#124A86]"
              onClick={() =>
                toast.info('演示版：语音输入会在识别后转成文字发送', {
                  description: '当前可直接输入，或点快捷指令演示',
                })
              }
            >
              <Mic className="size-[18px]" strokeWidth={1.9} />
            </button>
            <input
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
              className="min-h-10 min-w-0 flex-1 bg-transparent px-1 text-[15px] text-[#10202F] outline-none placeholder:text-[#8494A3]"
            />
            <button
              type="button"
              aria-label="发送"
              disabled={!input.trim() || thinking}
              onClick={() => sendMessage(input)}
              className="flex size-[38px] shrink-0 items-center justify-center rounded-full bg-[#124A86] text-white disabled:opacity-40"
            >
              <Send className="size-[17px]" strokeWidth={1.9} />
            </button>
          </div>
        </div>
      ) : null}

      <MobileTabBar
        items={bottomTabItems.map((item) => ({
          ...item,
          badge:
            item.id === 'tasks'
              ? todoCount
              : item.id === 'campuses'
                ? campusRows.filter((row) => row.risk !== 'ok').length
                : 0,
        }))}
        activeId={tab}
        onSelect={(id) => {
          if (isPatrol && id === 'tasks') {
            navigate('/mobile?tab=pending');
            return;
          }
          setTab(id as AgentTab);
        }}
      />

      <Sheet
        open={reportKind !== null}
        onOpenChange={(open) => {
          if (!open) setReportKind(null);
        }}
      >
        <SheetContent side="bottom" className="mx-auto max-h-[88%] max-w-[430px] rounded-t-3xl p-0">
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
              <div className="rounded-2xl bg-[#F4F8FC] p-3.5">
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
                        className="flex gap-2 text-[13px] leading-relaxed text-[#172736]"
                      >
                        <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary/60" />
                        <span>{line}</span>
                      </p>
                    ))}
                  </div>
                </section>
              ))}
              <p className="rounded-2xl border border-border bg-[#F7F9FC] px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
                本报告由安盾 Personal Agent 根据当前演示数据自动汇总，不替代人工审核。
              </p>
              <div className="flex gap-2 pb-2">
                <Button
                  className="h-11 flex-1 rounded-xl text-[14px]"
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
                  className="h-11 rounded-xl px-4 text-[14px]"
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
        <SheetContent side="bottom" className="mx-auto max-h-[85%] max-w-[430px] rounded-t-3xl p-0">
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="text-[18px]">执行记录</SheetTitle>
          </SheetHeader>
          <div className="space-y-2 overflow-y-auto px-5 py-4">
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              演示版记录最近 50 条本地工具调用、确认与拦截结果。
            </p>
            {auditLogs.length === 0 ? (
              <p className="rounded-2xl bg-muted/50 px-3.5 py-3 text-[14px] text-muted-foreground">
                还没有执行记录，去问问助手或点一个快捷指令试试。
              </p>
            ) : (
              auditLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="rounded-2xl border border-border bg-white px-3.5 py-3"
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
                  <p className="mt-1 text-[13px] leading-relaxed text-[#172736]">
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
      <Sheet open={roleOpen} onOpenChange={setRoleOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto max-h-[85%] w-full max-w-md gap-0 rounded-t-[28px] border-0 bg-white px-5 pb-4 pt-2.5 [&>button]:hidden"
        >
          <div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-[#D5DDE6]" />
          <SheetHeader className="gap-1 p-0 text-left">
            <SheetTitle className="text-[19px] font-bold text-[#10202F]">切换角色</SheetTitle>
            <p className="text-[13px] text-[#55677A]">演示用：切换后看到对应角色能做的事</p>
          </SheetHeader>
          <div className="mt-4 space-y-2">
            {users.map((user) => (
              <button
                key={user.id}
                type="button"
                onClick={() => {
                  switchUser(user.id);
                  setTab('today');
                  setRoleOpen(false);
                  toast.success(`已切换为 ${user.name} · ${user.roleLabel}`);
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors',
                  user.id === currentUser.id
                    ? 'border-[#124A86] bg-[#E6EEF8]'
                    : 'border-[#0f1f2e14] bg-white active:bg-[#F4F8FC]',
                )}
              >
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl',
                    user.id === currentUser.id
                      ? 'bg-[#124A86] text-white'
                      : 'bg-[#EDF2F8] text-[#124A86]',
                  )}
                >
                  <UserRound className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-[#10202F]">
                    {user.name} · {user.roleLabel}
                  </span>
                  <span className="mt-0.5 block truncate text-[12.5px] text-[#55677A]">
                    {user.title}
                  </span>
                </span>
                {user.id === currentUser.id ? (
                  <span className="shrink-0 text-[13px] font-semibold text-[#124A86]">当前</span>
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-[#8494A3]" strokeWidth={2} />
                )}
              </button>
            ))}
          </div>
          <div className="mx-auto mt-4 h-[5px] w-[134px] rounded-full bg-[#10202F]/90" />
        </SheetContent>
      </Sheet>
      </Sheet>
    </div>
  );
};

const AUDIT_STATUS_LABEL: Record<AgentAuditStatus, string> = {
  done: '已执行',
  proposed: '待确认',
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
