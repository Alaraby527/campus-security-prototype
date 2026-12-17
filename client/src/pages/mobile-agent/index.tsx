import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRightLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  LogOut,
  MapPin,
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
  if (hour < 6) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 18) return '下午好';
  return '晚上好';
};

const MobileAgentPage: React.FC = () => {
  const navigate = useNavigate();
  const now = useNow(1000);
  const { setMode } = useViewMode();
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

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AgentAuditLog[]>([]);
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
    if ((messages.length === 0 && !thinking) || !scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, thinking]);

  useEffect(() => {
    setMessages([]);
    setInput('');
    setThinking(false);
    setAuditLogs(loadAgentAuditLogs());
  }, [currentUser?.id]);

  if (!currentUser) return null;

  const roleLabel = ROLE_LABELS[role];
  const campus = isOps ? null : campusOf(currentUser.campusId);
  const campusLabel = isOps
    ? '全域 · 多校区'
    : campus?.shortName ?? (isPatrol ? member?.campusId : '本校区');
  const greeting = greetingOf(new Date(now).getHours());
  const timeLabel = `${pad(new Date(now).getHours())}:${pad(new Date(now).getMinutes())}`;

  const topEventAssignee = topEvent
    ? patrolNameOf(patrolMembers, topEvent.assigneeId)
    : undefined;

  const agentSummary = isPatrol
    ? activeReminder
      ? `在岗提醒还没处理：${activeReminder.buildingName} · ${activeReminder.areaName}。`
      : openTasks.length > 0
        ? `还有 ${openTasks.length} 个任务没做完，最紧急的是「${topTask?.title ?? '现场任务'}」。`
        : '今天的任务都做完了，有新的派单我会马上提醒你。'
    : topEvent
      ? topEvent.level === 'L3'
        ? `${topEvent.buildingName}有 L3 ${TYPE_LABELS[topEvent.type]}事件${
            topEvent.status === 'dispatched'
              ? topEventAssignee
                ? `，已派给 ${topEventAssignee} 处理`
                : '，已进入处置'
              : '还没确认，建议马上处理'
          }。`
        : `现在有 ${activeEvents.length} 条活跃告警，其中 ${pendingConfirmCount} 条待确认。`
      : '当前没有活跃告警，我会继续替你盯着。';

  const topAdvice = isPatrol
    ? activeReminder
      ? '先在手机上点「我在岗」或「申请异议」，超时才会往上报，不影响考核。'
      : topTask
        ? `建议现在打开任务页，点「开始处理」，到场后点「我到了」，做完拍照回传。`
        : '保持手机畅通，值班室派单后会第一时间出现在这里。'
    : topEvent
      ? topEvent.level === 'L3'
        ? topEvent.status === 'dispatched'
          ? `建议点「看现场」盯住处置进度${topEvent.broadcastSent ? '' : '，还没播报广播，可以先播报疏散词'}。`
          : '建议先点「看现场」核对画面，然后确认并派给最近的在线保安。'
        : '先看现场确认是否真实，再决定派单、转现场或标记误报。'
      : '没有需要马上处理的告警，可以问我今天的情况。';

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
        id: `a-${seqRef.current}`,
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
      { id: `u-${seqRef.current}`, role: 'user', content: text },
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

  const quickPrompts = isPatrol
    ? ['我到了', '我有哪些任务？', '现场情况怎么上报？', '打给值班室']
    : isOps
      ? ['今天哪个校区风险最高？', '今天误报情况怎么样？', '还有哪些待确认告警？', '本周安全简报']
      : ['为什么判为 L3？', '派最近的保安去现场', '播报疏散广播', '今天还有哪些待处理？'];

  const otherEvents = activeEvents.slice(1, 4);
  const otherTasks = openTasks.slice(1, 4);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f7f6] text-foreground">
      <header className="relative shrink-0 overflow-hidden bg-[#0B3B37] px-4 pb-4 pt-4 text-white">
        <div className="pointer-events-none absolute -right-6 -top-10 size-28 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold leading-tight">安盾个人助手</p>
              <p className="mt-0.5 truncate text-[12px] text-white/65">
                {roleLabel} · {campusLabel}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[13px] tnum text-white/85">
            {timeLabel}
          </span>
        </div>
      </header>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-[26px] font-semibold leading-tight tracking-tight">
              {greeting}，{currentUser.name}
            </h1>
            <p className="mt-1 text-[14px] text-muted-foreground">{currentUser.title}</p>
          </div>
          <span className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10 text-[16px] font-semibold text-primary">
            {currentUser.name.slice(0, 1)}
          </span>
        </div>

        <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/[0.07] px-3 py-1.5 text-[14px] text-primary">
          <span className="relative flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-status-online opacity-50" />
            <span className="relative inline-flex size-2 rounded-full bg-status-online" />
          </span>
          <span>
            {isPatrol
              ? `今天还有 ${openTasks.length} 个未完成任务，在岗状态正常`
              : isOps
                ? `${campuses.length} 个校区 · ${activeEvents.length} 条活跃告警 · ${pendingConfirmCount} 条待确认`
                : `正在关注 ${activeEvents.length} 条活跃告警 · ${pendingConfirmCount} 条待确认`}
          </span>
        </div>

        <section className="mt-4 rounded-3xl border border-border bg-white p-4 shadow-[0_10px_30px_-18px_rgba(14,107,99,0.35)]">
          {isPatrol ? (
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
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                    <Sparkles className="size-4" /> 助手建议
                  </p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#294642]">{topAdvice}</p>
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
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                    <Sparkles className="size-4" /> 助手建议
                  </p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#294642]">{topAdvice}</p>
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
                <h2 className="mt-3 text-[20px] font-semibold leading-snug">
                  今天的任务都做完了
                </h2>
                <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
                  值班室派了新任务，我会第一时间在这里提醒你。
                </p>
                <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
                  <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                    <Sparkles className="size-4" /> 助手建议
                  </p>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-[#294642]">{topAdvice}</p>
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
              <p className="mt-2 text-[15px] leading-relaxed text-[#3f5553]">{agentSummary}</p>
              <div className="mt-3 rounded-2xl bg-[#eef5f3] p-3">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
                  <Sparkles className="size-4" /> 助手建议
                </p>
                <p className="mt-1.5 text-[15px] leading-relaxed text-[#294642]">{topAdvice}</p>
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
                没有需要马上处理的告警，我会继续替你盯着。
              </p>
            </>
          )}
        </section>

        {((!isPatrol && otherEvents.length > 0) || (isPatrol && otherTasks.length > 0)) ? (
          <section className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">其他待办</h3>
              <Link
                to={todoPath}
                className="flex items-center gap-0.5 text-[13px] text-primary"
              >
                查看全部 <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="mt-2 space-y-2">
              {isPatrol
                ? otherTasks.map((task) => (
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
                        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                          {task.location} · {clockOf(task.createdAt)}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))
                : otherEvents.map((event) => (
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
                          <span className="truncate text-[15px] font-medium">
                            {isOps ? `${campusOf(event.campusId)?.shortName ?? ''} · ` : ''}
                            {event.buildingName} {TYPE_LABELS[event.type]}
                          </span>
                        </span>
                        <span className="mt-1 block truncate text-[13px] text-muted-foreground">
                          {STATUS_LABELS[event.status]} · {event.areaName}
                        </span>
                      </span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  ))}
            </div>
          </section>
        ) : null}

        <section className="mt-5">
          <h3 className="text-[15px] font-semibold">可以直接对我说</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendMessage(prompt)}
                disabled={thinking}
                className="rounded-full border border-border bg-white px-3 py-2 text-left text-[14px] text-[#35504d] transition-colors active:bg-primary/10 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </section>

        {(messages.length > 0 || thinking) && (
          <section className="mt-5 space-y-3">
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
                    <div className="rounded-2xl rounded-tl-md border border-border bg-white px-3.5 py-2.5 text-[15px] leading-relaxed text-[#294642] whitespace-pre-line">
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
            {thinking && (
              <div className="flex items-start gap-2">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Sparkles className="size-4" />
                </span>
                <div className="rounded-2xl rounded-tl-md border border-border bg-white px-3.5 py-2.5 text-[14px] text-muted-foreground">
                  正在查看当前数据…
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      <div className="shrink-0 border-t border-border bg-white/95 px-4 pb-2 pt-3 backdrop-blur">
        <div className="flex items-end gap-2 rounded-[24px] border border-border bg-[#f4f7f6] p-2">
          <button
            type="button"
            aria-label="语音输入"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm"
            onClick={() =>
              toast.info('演示版：语音输入会在识别后转成文字发送', {
                description: '当前可直接输入，或点下面的快捷指令演示',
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

      <nav className="grid shrink-0 grid-cols-3 border-t border-border bg-white pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          className="flex flex-col items-center gap-1 py-2.5 text-primary"
          aria-current="page"
        >
          <Sparkles className="size-5" />
          <span className="text-xs font-medium">助手</span>
        </button>
        <Link
          to={todoPath}
          className="relative flex flex-col items-center gap-1 py-2.5 text-muted-foreground"
        >
          <ClipboardList className="size-5" />
          <span className="text-xs">待办</span>
          {todoCount > 0 ? (
            <span className="absolute right-[calc(50%-22px)] top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-l3 px-1 text-[10px] font-medium text-white tnum">
              {todoCount}
            </span>
          ) : null}
        </Link>
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="flex flex-col items-center gap-1 py-2.5 text-muted-foreground"
        >
          <UserRound className="size-5" />
          <span className="text-xs">我的</span>
        </button>
      </nav>

      <Sheet open={profileOpen} onOpenChange={setProfileOpen}>
        <SheetContent side="bottom" className="mx-auto max-h-[85%] max-w-[430px] rounded-t-3xl p-0">
          <SheetHeader className="border-b border-border px-5 py-4 text-left">
            <SheetTitle className="text-[18px]">我的</SheetTitle>
          </SheetHeader>
          <div className="space-y-4 overflow-y-auto px-5 py-4">
            <div className="flex items-center gap-3 rounded-2xl border border-border bg-[#f4f7f6] p-3.5">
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
                      setProfileOpen(false);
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

            <div className="rounded-2xl border border-border bg-[#f4f7f6] p-3.5">
              <p className="text-[14px] font-medium text-muted-foreground">
                Agent 运行状态
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-white p-2.5">
                  <p className="text-[12px] text-muted-foreground">角色策略</p>
                  <p className="mt-0.5 text-[14px] font-medium">{roleLabel}</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {toolSummary.read} 只读 · {toolSummary.write} 写工具
                  </p>
                </div>
                <div className="rounded-xl bg-white p-2.5">
                  <p className="text-[12px] text-muted-foreground">主动提醒</p>
                  <p className="mt-0.5 text-[14px] font-medium">两级触发</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    首屏只保留 1 条
                  </p>
                </div>
                <div className="rounded-xl bg-white p-2.5">
                  <p className="text-[12px] text-muted-foreground">记忆边界</p>
                  <p className="mt-0.5 text-[14px] font-medium">会话 / 任务本地</p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    不存视频 / 人脸
                  </p>
                </div>
                <div className="rounded-xl bg-white p-2.5">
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
                  setProfileOpen(false);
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
                setProfileOpen(false);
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
                setProfileOpen(false);
                logout();
                navigate('/login');
              }}
            >
              <LogOut className="size-4" /> 退出登录
            </Button>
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
