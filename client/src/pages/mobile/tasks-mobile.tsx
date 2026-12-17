import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  Brain,
  CheckCircle2,
  ClipboardList,
  Map as MapIcon,
  MessageCircle,
  Phone,
  Sun,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { DUTY_PHONE } from '@/store/demo-data';
import { ROLE_LABELS, TYPE_PLAIN } from '@/store/labels';
import type { GuardReminder, PatrolMember, PatrolTask } from '@/store/types';

import { CompleteSheet } from './complete-sheet';
import { TaskCard } from './task-card';

const MOBILE_TABS = ['pending', 'active', 'done'] as const;
type MobileTab = (typeof MOBILE_TABS)[number];

const isMobileTab = (value: string): value is MobileTab =>
  (MOBILE_TABS as readonly string[]).includes(value);

const isToday = (value: string): boolean => {
  const d = new Date(value);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

const timeOf = (value?: string) => {
  if (!value) return '--:--';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const APPEAL_REASONS = ['系统误判', '临时走开已回岗', '替班未同步', '帮学生 / 家长处理事情'];

const NAV_ITEMS = [
  { id: 'today', label: '今天', icon: Sun },
  { id: 'chat', label: '对话', icon: MessageCircle },
  { id: 'tasks', label: '任务', icon: ClipboardList },
  { id: 'memories', label: '记忆', icon: Brain },
  { id: 'me', label: '我的', icon: UserRound },
] as const;

/**
 * 移动端专属「我的任务」页：沿用 Personal Agent 的深绿顶栏 + 底部五入口，
 * 在 430px 手机画框内展示待办、在岗提醒、任务步骤与完成面板。
 */
const MobileTasksPage: React.FC = () => {
  const {
    state,
    currentUser,
    patrolMembers,
    campuses,
    eventById,
    completeTask,
    guardRespond,
    guardAppeal,
  } = useAppStore();
  const navigate = useNavigate();
  const now = useNow(1000);
  const scrollRef = useRef<HTMLElement | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: MobileTab = isMobileTab(tabParam ?? '') ? (tabParam as MobileTab) : 'pending';
  const setTab = useCallback(
    (next: MobileTab): void => {
      const params = new URLSearchParams(searchParams);
      params.set('tab', next);
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [tab]);

  const [pendingComplete, setPendingComplete] = useState<PatrolTask | null>(null);
  const [appealTarget, setAppealTarget] = useState<GuardReminder | null>(null);
  const [appealReason, setAppealReason] = useState(APPEAL_REASONS[0]);
  const [appealNote, setAppealNote] = useState('');

  const readOnly = currentUser?.role !== 'patrol';
  const isPatrol = currentUser?.role === 'patrol';

  const member: PatrolMember = useMemo(() => {
    const matched = currentUser?.patrolMemberId
      ? patrolMembers.find((item) => item.id === currentUser.patrolMemberId)
      : undefined;
    return matched ?? patrolMembers.find((item) => item.online) ?? patrolMembers[0];
  }, [currentUser?.patrolMemberId, patrolMembers]);

  const campusName = useMemo(
    () => campuses.find((campus) => campus.id === member.campusId)?.shortName ?? member.campusId,
    [campuses, member.campusId],
  );

  const myReminders = useMemo(
    () =>
      (state.guardReminders ?? []).filter(
        (item) =>
          item.guardName === member.name &&
          (item.status === 'reminded' || item.status === 'appealed'),
      ),
    [state.guardReminders, member.name],
  );

  const memberTasks: PatrolTask[] = useMemo(
    () =>
      state.tasks
        .filter((task) => task.patrolId === member.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.tasks, member.id],
  );

  const todays = useMemo(
    () => memberTasks.filter((task) => isToday(task.createdAt)),
    [memberTasks],
  );
  const showingHistory = todays.length === 0;
  const todayTasks = useMemo(
    () =>
      showingHistory
        ? memberTasks.filter((task) => task.status !== 'done')
        : todays,
    [showingHistory, memberTasks, todays],
  );

  const counts = useMemo(
    () => ({
      pending: todayTasks.filter((task) => task.status === 'pending').length,
      active: todayTasks.filter(
        (task) => task.status === 'accepted' || task.status === 'arrived',
      ).length,
      done: todayTasks.filter((task) => task.status === 'done').length,
    }),
    [todayTasks],
  );

  const tabTasks: Record<MobileTab, PatrolTask[]> = useMemo(
    () => ({
      pending: todayTasks.filter((task) => task.status === 'pending'),
      active: todayTasks.filter(
        (task) => task.status === 'accepted' || task.status === 'arrived',
      ),
      done: todayTasks.filter((task) => task.status === 'done'),
    }),
    [todayTasks],
  );

  const handleCompleteSubmit = (taskId: string, note: string): void => {
    const task = state.tasks.find((item) => item.id === taskId);
    completeTask(taskId, note);
    setPendingComplete(null);
    setTab('done');
    toast.success(
      task?.eventId
        ? '任务已完成，这条告警也一起处理好了'
        : '巡检任务已完成，已经记下来了',
    );
  };

  const clock = `${String(new Date(now).getHours()).padStart(2, '0')}:${String(
    new Date(now).getMinutes(),
  ).padStart(2, '0')}`;

  const roleLabel = currentUser ? ROLE_LABELS[currentUser.role] : '';
  const openCount = counts.pending + counts.active;
  const tabs: { id: MobileTab; label: string; count: number }[] = [
    { id: 'pending', label: '待处理', count: counts.pending },
    { id: 'active', label: '进行中', count: counts.active },
    { id: 'done', label: '已完成', count: counts.done },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f7f6] text-foreground">
      <header className="relative shrink-0 overflow-hidden bg-[#0B3B37] px-4 pb-4 pt-4 text-white">
        <div className="pointer-events-none absolute -right-6 -top-10 size-28 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/agent?tab=tasks')}
              aria-label="返回任务"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition-colors active:bg-white/20"
            >
              <ArrowLeft className="size-4.5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight">我的任务</p>
              <p className="mt-0.5 truncate text-[11px] text-white/60">
                {roleLabel} · {isPatrol ? campusName : '全部校区'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-white/10 bg-white/10 px-2.5 py-1 text-[12px] tnum text-white/85">
              {clock}
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-white/15 text-[13px] font-semibold text-white">
              {currentUser?.name.slice(0, 1)}
            </span>
          </div>
        </div>
        <h1 className="mt-4 text-[24px] font-semibold leading-tight">我的巡检任务</h1>
        <p className="mt-1 text-[13px] text-white/65">
          {isPatrol
            ? `${member.name} · ${campusName} · ${
                openCount > 0 ? `还有 ${openCount} 条没做完` : '今天要做的都做完了'
              }`
            : '查看并跟进保安的巡检任务'}
        </p>
      </header>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
        <div className="space-y-4">
          <section className="rounded-3xl border border-border bg-white p-4">
            <p className="text-[12px] text-muted-foreground">当前任务</p>
            <div className="mt-1 flex items-end justify-between gap-3">
              <p className="text-[28px] font-semibold leading-none tnum">
                {openCount}
                <span className="ml-1 text-[13px] font-normal text-muted-foreground">项</span>
              </p>
              <p className="pb-0.5 text-right text-[12px] text-muted-foreground">
                待处理 {counts.pending} · 进行中 {counts.active} · 已完成 {counts.done}
              </p>
            </div>
            {isPatrol ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button asChild variant="outline" className="h-10 rounded-xl text-[14px]">
                  <Link to="/map">
                    <MapIcon className="size-4" /> 校园地图
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-10 rounded-xl text-[14px]">
                  <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                    <Phone className="size-4" /> 打给值班室
                  </a>
                </Button>
              </div>
            ) : null}
          </section>

          {readOnly ? (
            <p className="rounded-2xl border border-status-l2/40 bg-status-l2/10 px-3.5 py-3 text-[13px] leading-relaxed">
              现在是查看状态。接单、到场打卡、完成这些操作，要切到保安本人。
            </p>
          ) : null}

          {isPatrol
            ? myReminders.map((item) => (
                <section
                  key={item.id}
                  className={cn(
                    'rounded-3xl border-2 bg-white p-4',
                    item.status === 'reminded'
                      ? 'border-status-l2'
                      : 'border-info/40',
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <BellRing className="mt-0.5 size-5 shrink-0 text-status-l2" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[16px] font-semibold leading-snug">
                        {item.status === 'reminded'
                          ? `系统提醒：${TYPE_PLAIN[item.type]}`
                          : '已申请异议，等队长复核'}
                      </p>
                      <p className="mt-1 text-[13px] text-muted-foreground">
                        {item.buildingName} · {item.areaName} · {timeOf(item.createdAt)}
                      </p>
                      {item.status === 'reminded' ? (
                        <>
                          <p className="mt-1.5 text-[13px] leading-relaxed">
                            请点下面按钮说明情况；
                            {item.appealDeadline
                              ? `${timeOf(item.appealDeadline)} 前可申请异议，`
                              : ''}
                            超时才会往上报告。
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              className="h-12 rounded-2xl text-[15px]"
                              onClick={() => {
                                guardRespond(item.id);
                                toast.success('已确认在岗，提醒关闭，不计考核');
                              }}
                            >
                              我在岗
                            </Button>
                            <Button
                              variant="outline"
                              className="h-12 rounded-2xl text-[15px]"
                              onClick={() => {
                                setAppealReason(APPEAL_REASONS[0]);
                                setAppealNote('');
                                setAppealTarget(item);
                              }}
                            >
                              申请异议
                            </Button>
                          </div>
                        </>
                      ) : (
                        <p className="mt-1.5 text-[13px] leading-relaxed">
                          原因：{item.appealReason}
                          {item.appealNote ? `（${item.appealNote}）` : ''}
                          <br />
                          队长复核前暂不上报，也不计考核。
                        </p>
                      )}
                    </div>
                  </div>
                </section>
              ))
            : null}

          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#e9efed] p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'rounded-xl px-2 py-2 text-[13px] font-medium transition-colors',
                  tab === item.id
                    ? 'bg-white text-foreground shadow-sm'
                    : 'text-muted-foreground',
                )}
              >
                {item.label} <span className="tnum">{item.count}</span>
              </button>
            ))}
          </div>

          <section className="space-y-3">
            {tabTasks[tab].length > 0 ? (
              tabTasks[tab].map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  event={task.eventId ? eventById(task.eventId) : undefined}
                  onComplete={(target) => setPendingComplete(target)}
                  onAccepted={() => setTab('active')}
                  readOnly={readOnly}
                />
              ))
            ) : (
              <div className="rounded-3xl border border-border bg-white px-4 py-8 text-center">
                <CheckCircle2 className="mx-auto size-6 text-primary/60" />
                <p className="mt-2 text-[15px] font-medium">这里暂时没有任务</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  值班室派了任务后会出现在这里，可以点上面的标签看其他任务。
                </p>
              </div>
            )}
          </section>
        </div>
      </main>

      <nav className="grid shrink-0 grid-cols-5 border-t border-border bg-white pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.id === 'tasks';
          const badge = item.id === 'tasks' ? openCount : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                navigate(item.id === 'today' ? '/agent' : `/agent?tab=${item.id}`)
              }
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

      <Dialog
        open={appealTarget !== null}
        onOpenChange={(next: boolean) => {
          if (!next) setAppealTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[19px]">申请异议</DialogTitle>
            <DialogDescription className="text-[14px]">
              选一个原因，补充说明可不填。提交后由学校安全负责人复核，复核前不上报。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {APPEAL_REASONS.map((reason) => (
                <Button
                  key={reason}
                  type="button"
                  variant={appealReason === reason ? 'default' : 'outline'}
                  className="h-11 whitespace-normal text-[14px]"
                  onClick={() => setAppealReason(reason)}
                >
                  {reason}
                </Button>
              ))}
            </div>
            <Textarea
              value={appealNote}
              onChange={(event) => setAppealNote(event.target.value)}
              placeholder="补充说明（选填）"
              className="min-h-[84px] text-[15px]"
            />
          </div>
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-12 text-[15px]"
              onClick={() => setAppealTarget(null)}
            >
              再想想
            </Button>
            <Button
              className="h-12 text-[15px]"
              onClick={() => {
                if (!appealTarget) return;
                guardAppeal(
                  appealTarget.id,
                  appealReason,
                  appealNote.trim() || undefined,
                );
                setAppealTarget(null);
                toast.success('已提交异议，等学校安全负责人复核');
              }}
            >
              提交异议
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CompleteSheet
        task={pendingComplete}
        open={pendingComplete !== null}
        onOpenChange={(next: boolean) => {
          if (!next) setPendingComplete(null);
        }}
        onSubmit={handleCompleteSubmit}
      />
    </div>
  );
};

export default MobileTasksPage;