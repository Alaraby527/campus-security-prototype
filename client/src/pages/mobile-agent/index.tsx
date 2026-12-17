import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowRightLeft,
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
  Monitor,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  UserRound,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';

import { LevelBadge } from '@/components/security/badges';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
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

type AgentTab = 'today' | 'chat' | 'tasks' | 'memories' | 'me';

const TABS: {
  id: AgentTab;
  label: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'today',
    label: '今天',
    title: '今天',
    subtitle: '安盾每天主动替你整理',
    icon: Sun,
  },
  {
    id: 'chat',
    label: '对话',
    title: '对话',
    subtitle: '直接问，或让安盾替你去办',
    icon: MessageCircle,
  },
  {
    id: 'tasks',
    label: '任务',
    title: '任务',
    subtitle: '需要你确认和处理的事项都在这',
    icon: ClipboardList,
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
    subtitle: '账号、角色与 Agent 运行状态',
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

  const rawTab = searchParams.get('tab') as AgentTab | null;
  const tab: AgentTab =
    rawTab && TABS.some((item) => item.id === rawTab) ? rawTab : 'today';
  const setTab = (next: AgentTab) => {
    setSearchParams(next === 'today' ? {} : { tab: next }, { replace: true });
  };

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [threadUserId, setThreadUserId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AgentAuditLog[]>([]);
  const [memoryOff, setMemoryOff] = useState<string[]>(() => loadMemoryOff());
  const scrollRef = useRef<HTMLElement | null>(null);
  const seqRef = useRef(0);

  const role = currentUser?.role ?? 'safety';
  const isPatrol = role === 'patrol';
  const isOps = role === 'ops';
  const isSafety = role === 'safety';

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
          ? `建议点「看现场」盯住处置进度${topEvent.broadcastSent ? '' : '，还没播报广播，可以先播报疏散词'}。`
          : '建议先点「看现场」核对画面，然后确认并派给最近的在线保安。'
        : '先看现场确认是否真实，再决定派单、转现场或标记误报。'
      : '没有需要马上处理的告警，可以问我今天的情况。';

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
  const memoryFacts = buildMemoryFacts(todayInput);
  const pendingActions = messages.filter((message) => message.pendingAction);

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

  const tabMeta = TABS.find((item) => item.id === tab) ?? TABS[0];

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
        <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#294642]">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#294642]">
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
        <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 为什么现在提醒你
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#294642]">{brief.whyPrimary}</p>
          <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#294642]">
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
        <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
            <Sparkles className="size-3.5" /> 建议
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[#294642]">{topAdvice}</p>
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
      <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
        <p className="flex items-center gap-1.5 text-[12px] font-medium text-primary">
          <Sparkles className="size-3.5" /> 为什么现在提醒你
        </p>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#294642]">{brief.whyPrimary}</p>
        <p className="mt-2 border-t border-primary/10 pt-2 text-[13px] leading-relaxed text-[#294642]">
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

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f7f6] text-foreground">
      <header className="relative shrink-0 overflow-hidden bg-[#0B3B37] px-4 pb-4 pt-4 text-white">
        <div className="pointer-events-none absolute -right-6 -top-10 size-28 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10">
              <Sparkles className="size-4.5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight">
                安盾 Personal Agent
              </p>
              <p className="mt-0.5 truncate text-[11px] text-white/60">
                {roleLabel} · {campusLabel}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[12px] tnum text-white/85">
              {timeLabel}
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-white/15 text-[13px] font-semibold text-white">
              {currentUser.name.slice(0, 1)}
            </span>
          </div>
        </div>

        {tab === 'today' ? (
          <>
            <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.18em] text-white/50">
              YOUR TODAY · {dateLabel}
            </p>
            <h1 className="mt-1 text-[24px] font-semibold leading-tight">
              {greeting}，{currentUser.name}
            </h1>
            <p className="mt-1 text-[13px] text-white/65">
              这是安盾为你整理的今天 · {isPatrol ? '巡检、在岗与交接' : isOps ? '多校区风险与日报' : '告警、设备与日报'}
            </p>
            <button
              type="button"
              onClick={() => setTab('chat')}
              className="mt-3 flex w-full items-center gap-2 rounded-2xl border border-white/10 bg-white/10 px-3.5 py-2.5 text-left text-[13px] text-white/75 backdrop-blur transition-colors active:bg-white/15"
            >
              <MessageCircle className="size-4 shrink-0 text-white/80" />
              问安盾：今天有什么风险、待办或要提醒的？
            </button>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-[24px] font-semibold leading-tight">{tabMeta.title}</h1>
            <p className="mt-1 text-[13px] text-white/65">{tabMeta.subtitle}</p>
          </>
        )}
      </header>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
        {tab === 'today' ? (
          <div className="space-y-5">
            <section className="rounded-3xl border border-border bg-white p-4 shadow-[0_10px_30px_-18px_rgba(14,107,99,0.35)]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/[0.08] px-2.5 py-1 text-[12px] font-medium text-primary">
                  <Sun className="size-3.5" /> {brief.periodLabel}
                </span>
                <span className="text-[11px] text-muted-foreground">{brief.generatedLabel}</span>
              </div>
              <h2 className="mt-3 text-[19px] font-semibold leading-snug">{brief.headline}</h2>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#3f5553]">{brief.summary}</p>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {brief.stats.map((stat) => (
                  <div key={stat.label} className="rounded-2xl bg-[#f1f6f4] px-2.5 py-2.5">
                    <p
                      className={cn(
                        'text-[20px] font-semibold leading-none tnum',
                        toneText[stat.tone],
                      )}
                    >
                      {stat.value}
                    </p>
                    <p className="mt-1.5 text-[12px] font-medium">{stat.label}</p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {stat.hint}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-2xl bg-[#f7faf9] p-2.5">
                <p className="px-0.5 text-[11px] font-medium text-muted-foreground">
                  Agent 的自动节奏
                </p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {brief.rhythm.map((item) => (
                    <div
                      key={item.time}
                      className={cn(
                        'rounded-xl px-1.5 py-1.5 text-center',
                        item.active ? 'bg-primary/[0.08]' : 'bg-white/70',
                      )}
                    >
                      <p
                        className={cn(
                          'flex items-center justify-center gap-1 text-[11px] font-semibold tnum',
                          item.done ? 'text-primary' : 'text-muted-foreground',
                        )}
                      >
                        {item.done ? <CheckCircle2 className="size-3" /> : <Clock3 className="size-3" />}
                        {item.time}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{item.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold">现在需要你</h3>
                <span className="text-[12px] text-muted-foreground">先处理这一件</span>
              </div>
              <div className="mt-2 rounded-3xl border border-border bg-white p-4 shadow-[0_10px_30px_-18px_rgba(14,107,99,0.35)]">
                {primaryCard}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold">今日日报</h3>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-medium',
                    dailyReport.status === 'auto'
                      ? 'bg-status-online/10 text-status-online'
                      : 'bg-status-l2/10 text-status-l2',
                  )}
                >
                  {dailyReport.status === 'auto' ? '已自动生成' : '实时草稿'}
                </span>
              </div>
              <div className="mt-2 rounded-3xl border border-border bg-white p-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[#eef5f3] text-primary">
                    <FileText className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-snug">{dailyReport.title}</p>
                    <p className="mt-1 text-[12px] text-muted-foreground">
                      {dailyReport.periodTag} · {dailyReport.generatedAt}
                    </p>
                  </div>
                </div>
                <div className="mt-3 space-y-2 rounded-2xl bg-[#f7faf9] p-3">
                  {dailyReport.sections.slice(0, 2).map((section) => (
                    <div key={section.heading}>
                      <p className="text-[12px] font-medium text-[#294642]">{section.heading}</p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                        · {section.lines[0]}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    className="h-10 flex-1 rounded-xl text-[14px]"
                    onClick={() => setReportOpen(true)}
                  >
                    <FileText className="size-4" /> 查看完整日报
                  </Button>
                  <Button
                    variant="outline"
                    className="h-10 rounded-xl px-3"
                    aria-label="复制日报"
                    onClick={() => void copyText(dailyReport.fullText, '日报已复制')}
                  >
                    <Copy className="size-4" />
                  </Button>
                </div>
              </div>
            </section>

            <section>
              <h3 className="text-[15px] font-semibold">安盾已经替你做了</h3>
              <div className="mt-2 rounded-3xl border border-border bg-white p-2">
                {brief.agentDid.map((item) => (
                  <div key={item} className="flex items-start gap-2.5 px-2.5 py-2.5">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p className="text-[13px] leading-relaxed text-[#294642]">{item}</p>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-[15px] font-semibold">安盾正在盯着</h3>
              <div className="mt-2 rounded-3xl border border-border bg-white p-2">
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
                  有变化会主动提醒你，不用一直盯着看板。
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-[15px] font-semibold">可以直接问安盾</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {brief.suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => askFromToday(prompt)}
                    disabled={thinking}
                    className="rounded-full border border-border bg-white px-3 py-2 text-left text-[13px] text-[#35504d] transition-colors active:bg-primary/10 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'chat' ? (
          <div className="space-y-5">
            {messages.length === 0 && !thinking ? (
              <section className="rounded-3xl border border-border bg-white p-4">
                <div className="flex items-center gap-2">
                  <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Sparkles className="size-4" />
                  </span>
                  <div>
                    <p className="text-[16px] font-semibold">我是安盾，你的随身安全助手</p>
                    <p className="text-[12px] text-muted-foreground">
                      不用每次重新交代背景，我记得你的角色和最近在盯的事
                    </p>
                  </div>
                </div>
                <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3 text-[13px] leading-relaxed text-[#294642]">
                  可以直接问我今天的风险、任务和日报；也可以让我派单、播报广播或确认任务——写操作都会先给你「待确认动作」卡，确认后才执行。
                </div>
              </section>
            ) : null}

            {messages.map((message) =>
              message.role === 'user' ? (
                <div key={message.id} className="flex justify-end">
                  <div className="max-w-[82%] rounded-2xl rounded-br-md bg-[#0B3B37] px-3.5 py-2.5 text-[15px] leading-relaxed text-white">
                    {message.content}
                  </div>
                </div>
              ) : (
                <div key={message.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Sparkles className="size-4" />
                  </span>
                  <div className="max-w-[86%] space-y-2">
                    <div className="whitespace-pre-line rounded-2xl rounded-tl-md border border-border bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-[#294642]">
                      {message.content}
                      {message.sources?.length ? (
                        <div className="mt-2 border-t border-border/70 pt-1.5 text-[12px] leading-relaxed text-muted-foreground">
                          依据：{message.sources.join(' · ')}
                        </div>
                      ) : null}
                    </div>
                    {message.pendingAction ? (
                      <div className="rounded-2xl border border-primary/25 bg-white p-3 shadow-sm">
                        <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                          <ShieldCheck className="size-3.5" /> 待确认动作 ·{' '}
                          {message.pendingAction.title}
                        </p>
                        <p className="mt-1.5 text-[14px] leading-relaxed text-[#294642]">
                          {message.pendingAction.description}
                        </p>
                        <div className="mt-3 flex gap-2">
                          <Button
                            size="sm"
                            className="h-9 flex-1 rounded-xl text-[14px]"
                            onClick={() => confirmPendingAction(message.id)}
                          >
                            {message.pendingAction.confirmLabel}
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
                    ) : null}
                  </div>
                </div>
              ),
            )}

            {thinking ? (
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="size-4" />
                </span>
                <div className="rounded-2xl rounded-tl-md border border-border bg-white px-3.5 py-2.5 text-[14px] text-muted-foreground">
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
                    className="rounded-full border border-border bg-white px-3 py-2 text-left text-[13px] text-[#35504d] transition-colors active:bg-primary/10 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {tab === 'tasks' ? (
          <div className="space-y-5">
            <section className="rounded-3xl border border-border bg-white p-4">
              <p className="text-[12px] text-muted-foreground">今天要处理</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <p className="text-[28px] font-semibold leading-none tnum">
                  {todoCount}
                  <span className="ml-1 text-[13px] font-normal text-muted-foreground">项</span>
                </p>
                <p className="pb-0.5 text-right text-[12px] text-muted-foreground">
                  {isPatrol
                    ? `${openTasks.length} 项巡检待处理 · ${completedTasks.length} 项已完成`
                    : `${activeEvents.length} 条活跃告警 · ${pendingConfirmCount} 条待确认`}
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
                      <p className="mt-1.5 text-[14px] leading-relaxed text-[#294642]">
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
                <h3 className="text-[15px] font-semibold">
                  {isPatrol ? '巡检任务' : '告警任务'}
                </h3>
                <Link
                  to={todoPath}
                  className="flex items-center gap-0.5 text-[13px] text-primary"
                >
                  打开完整页面 <ChevronRight className="size-3.5" />
                </Link>
              </div>
              <div className="mt-2 space-y-2">
                {isPatrol ? (
                  openTasks.length > 0 ? (
                    openTasks.map((task) => (
                      <Link
                        key={task.id}
                        to={`/mobile?tab=${task.status === 'pending' ? 'pending' : 'active'}`}
                        className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3"
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-xl',
                            task.priority === 'high'
                              ? 'bg-status-l3/10 text-status-l3'
                              : 'bg-primary/10 text-primary',
                          )}
                        >
                          <ClipboardList className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">
                            {task.title}
                          </span>
                          <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                            {task.location} · {clockOf(task.createdAt)} ·{' '}
                            {task.status === 'pending'
                              ? '待处理'
                              : task.status === 'accepted'
                                ? '已接单'
                                : '已到场'}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    ))
                  ) : (
                    <p className="rounded-2xl border border-border bg-white px-3.5 py-4 text-[14px] text-muted-foreground">
                      当前没有待处理的巡检任务。
                    </p>
                  )
                ) : activeEvents.length > 0 ? (
                  activeEvents.map((event) => (
                    <Link
                      key={event.id}
                      to={`/alerts/${event.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-border bg-white px-3.5 py-3"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#eef5f3] text-primary">
                        <Activity className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <LevelBadge level={event.level} compact />
                          <span className="truncate text-[14px] font-medium">
                            {isOps ? `${campusOf(event.campusId)?.shortName ?? ''} · ` : ''}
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

            {isPatrol && completedTasks.length > 0 ? (
              <section>
                <h3 className="text-[15px] font-semibold">已完成 · {completedTasks.length}</h3>
                <div className="mt-2 space-y-2">
                  {completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="flex items-center gap-3 rounded-2xl border border-border bg-white/70 px-3.5 py-3"
                    >
                      <CheckCircle2 className="size-4 shrink-0 text-status-online" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium text-muted-foreground">
                          {task.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                          {task.location} · {task.doneAt ? clockOf(task.doneAt) : clockOf(task.createdAt)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {!isPatrol ? (
              <Link
                to={todoPath}
                className="flex items-center justify-center gap-1.5 rounded-2xl border border-border bg-white px-3.5 py-3 text-[14px] font-medium text-primary"
              >
                进入告警中心看全部记录 <ChevronRight className="size-4" />
              </Link>
            ) : null}
          </div>
        ) : null}

        {tab === 'memories' ? (
          <div className="space-y-4">
            <section className="rounded-3xl border border-border bg-white p-4">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Brain className="size-5" />
                </span>
                <div>
                  <p className="text-[15px] font-semibold">安盾对你的长期了解</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                    来自你的角色、班次和最近处理过的事项。每条都可以关掉或恢复，关掉后后续简报和对话不再使用。
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[#f1f6f4] px-3 py-2 text-[12px] text-muted-foreground">
                <ShieldCheck className="size-3.5 shrink-0 text-primary" />
                记忆只保存在当前浏览器；不记录视频、人脸和健康档案
              </div>
            </section>

            <section className="space-y-2">
              {memoryFacts.map((fact) => {
                const enabled = !memoryOff.includes(fact.id);
                return (
                  <div
                    key={fact.id}
                    className={cn(
                      'rounded-2xl border bg-white p-3.5 transition-opacity',
                      enabled ? 'border-border' : 'border-border/60 opacity-55',
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="rounded-full bg-[#eef5f3] px-2 py-0.5 text-[11px] font-medium text-primary">
                        {fact.category}
                      </span>
                      <Switch
                        checked={enabled}
                        onCheckedChange={() => toggleMemory(fact.id)}
                        aria-label={`${enabled ? '忘掉' : '记住'}：${fact.title}`}
                      />
                    </div>
                    <p className="mt-2 text-[12px] text-muted-foreground">{fact.title}</p>
                    <p className="mt-0.5 text-[14px] font-medium leading-snug text-[#294642]">
                      {enabled ? fact.value : '已忘掉'}
                    </p>
                  </div>
                );
              })}
            </section>

            <div className="flex items-center justify-between px-1 text-[12px] text-muted-foreground">
              <span>
                已记住 {memoryFacts.length - memoryOff.length}/{memoryFacts.length} 条
              </span>
              {memoryOff.length > 0 ? (
                <button
                  type="button"
                  onClick={resetMemory}
                  className="font-medium text-primary"
                >
                  恢复全部记忆
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {tab === 'me' ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-[18px] font-semibold text-primary">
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
                      'flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors',
                      user.id === currentUser.id
                        ? 'border-primary/40 bg-primary/[0.07]'
                        : 'border-border bg-white',
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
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

            <div className="rounded-2xl border border-border bg-white p-3.5">
              <p className="text-[14px] font-medium text-muted-foreground">
                Agent 运行状态
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#f7faf9] p-2.5">
                  <p className="text-[12px] text-muted-foreground">角色策略</p>
                  <p className="mt-0.5 text-[14px] font-medium">{roleLabel}</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {toolSummary.read} 只读 · {toolSummary.write} 写工具
                  </p>
                </div>
                <div className="rounded-xl bg-[#f7faf9] p-2.5">
                  <p className="text-[12px] text-muted-foreground">主动节奏</p>
                  <p className="mt-0.5 text-[14px] font-medium">早晚报 + 日报</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    07:30 / 12:30 / 20:30
                  </p>
                </div>
                <div className="rounded-xl bg-[#f7faf9] p-2.5">
                  <p className="text-[12px] text-muted-foreground">长期记忆</p>
                  <p className="mt-0.5 text-[14px] font-medium">本地可管理</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    可查看 / 可忘掉
                  </p>
                </div>
                <div className="rounded-xl bg-[#f7faf9] p-2.5">
                  <p className="text-[12px] text-muted-foreground">权限闸门</p>
                  <p className="mt-0.5 text-[14px] font-medium">写操作需确认</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    越权请求直接拦截
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                className="mt-3 h-10 w-full rounded-xl text-[14px]"
                onClick={() => {
                  setAuditLogs(loadAgentAuditLogs());
                  setAuditOpen(true);
                }}
              >
                <ClipboardList className="size-4" /> 查看执行记录
              </Button>
            </div>

            <Button
              variant="outline"
              className="h-12 w-full rounded-2xl text-[15px]"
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
              className="h-12 w-full rounded-2xl border-destructive/30 text-[15px] text-destructive"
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
        <div className="shrink-0 border-t border-border bg-white/95 px-4 pb-2 pt-3 backdrop-blur">
          <div className="flex items-end gap-2 rounded-[24px] border border-border bg-[#f4f7f6] p-2">
            <button
              type="button"
              aria-label="语音输入"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm"
              onClick={() =>
                toast.info('演示版：语音输入会在识别后转成文字发送', {
                  description: '当前可直接输入，或点快捷指令演示',
                })
              }
            >
              <Mic className="size-[18px]" />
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
              className="min-h-10 min-w-0 flex-1 bg-transparent px-1 text-[15px] outline-none placeholder:text-muted-foreground"
            />
            <button
              type="button"
              aria-label="发送"
              disabled={!input.trim() || thinking}
              onClick={() => sendMessage(input)}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm disabled:opacity-40"
            >
              <Send className="size-[18px]" />
            </button>
          </div>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">
            演示版：写操作需确认；工具调用与结果仅保存在本地浏览器
          </p>
        </div>
      ) : null}

      <nav className="grid shrink-0 grid-cols-5 border-t border-border bg-white pb-[env(safe-area-inset-bottom)]">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          const badge =
            item.id === 'tasks'
              ? todoCount
              : item.id === 'chat'
                ? pendingActions.length
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex flex-col items-center gap-1 py-2.5 transition-colors',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className="size-5" />
              <span className="text-[11px] font-medium">{item.label}</span>
              {badge > 0 ? (
                <span className="absolute right-[calc(50%-20px)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-l3 px-1 text-[10px] font-medium text-white tnum">
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <Sheet open={reportOpen} onOpenChange={setReportOpen}>
        <SheetContent side="bottom" className="mx-auto max-h-[88%] max-w-[430px] rounded-t-3xl p-0">
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="text-[18px]">今日安全日报</SheetTitle>
            <p className="text-[12px] text-muted-foreground">
              {dailyReport.periodTag} · {dailyReport.generatedAt}
            </p>
          </SheetHeader>
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            <div className="rounded-2xl bg-[#f1f6f4] p-3.5">
              <p className="text-[16px] font-semibold leading-snug">{dailyReport.title}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {currentUser.name} · {roleLabel} · {campusLabel}
              </p>
            </div>
            {dailyReport.sections.map((section, index) => (
              <section key={section.heading}>
                <h3 className="text-[14px] font-semibold">
                  {index + 1}. {section.heading}
                </h3>
                <div className="mt-1.5 space-y-1.5">
                  {section.lines.map((line) => (
                    <p key={line} className="flex gap-2 text-[13px] leading-relaxed text-[#294642]">
                      <span className="mt-[7px] size-1 shrink-0 rounded-full bg-primary/60" />
                      <span>{line}</span>
                    </p>
                  ))}
                </div>
              </section>
            ))}
            <p className="rounded-2xl border border-border bg-[#f7faf9] px-3 py-2.5 text-[12px] leading-relaxed text-muted-foreground">
              本日报由安盾 Personal Agent 根据当前演示数据自动汇总，不替代人工审核。
            </p>
            <div className="flex gap-2 pb-2">
              <Button
                className="h-11 flex-1 rounded-xl text-[14px]"
                onClick={() => void copyText(dailyReport.fullText, '日报已复制')}
              >
                <Copy className="size-4" /> 复制日报全文
              </Button>
              <Button
                variant="outline"
                className="h-11 rounded-xl px-4 text-[14px]"
                onClick={() => setReportOpen(false)}
              >
                关闭
              </Button>
            </div>
          </div>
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
                  <p className="mt-1 text-[13px] leading-relaxed text-[#294642]">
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