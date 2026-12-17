import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  Map as MapIcon,
  Phone,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { ConfirmAction } from '@/components/security/confirm-action';
import { EmptyState } from '@/components/security/page-header';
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

import { bottomTabsFor } from '@/lib/agent-tabs';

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

/**
 * 移动端「我的巡检任务」页：与个人助手同一顶栏与底栏（底栏按角色取自 bottomTabsFor），
 * 展示待办、在岗提醒、任务步骤与完成面板。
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
  const [onDutyTarget, setOnDutyTarget] = useState<GuardReminder | null>(null);
  const [appealReason, setAppealReason] = useState(APPEAL_REASONS[0]);
  const [appealNote, setAppealNote] = useState('');

  const readOnly = currentUser?.role !== 'patrol';
  const isPatrol = currentUser?.role === 'patrol';

  // 只认当前账号绑定的保安档案；找不到就显示空态，不借用别人的任务
  const member: PatrolMember | undefined = useMemo(
    () =>
      currentUser?.patrolMemberId
        ? patrolMembers.find((item) => item.id === currentUser.patrolMemberId)
        : undefined,
    [currentUser?.patrolMemberId, patrolMembers],
  );

  const campusName = useMemo(
    () =>
      member
        ? campuses.find((campus) => campus.id === member.campusId)?.shortName ?? member.campusId
        : '',
    [campuses, member],
  );

  // GuardReminder 只有姓名字段，按「姓名 + 校区」匹配，避免不同校区同名保安串号
  const myReminders = useMemo(
    () =>
      member
        ? (state.guardReminders ?? []).filter(
            (item) =>
              item.guardName === member.name &&
              item.campusId === member.campusId &&
              (item.status === 'reminded' || item.status === 'appealed'),
          )
        : [],
    [state.guardReminders, member],
  );

  // 非保安角色（只读查看）看全部任务；保安只看自己的
  const memberTasks: PatrolTask[] = useMemo(
    () =>
      state.tasks
        .filter((task) => (isPatrol ? task.patrolId === member?.id : true))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.tasks, member, isPatrol],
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

  const role = currentUser?.role ?? 'patrol';
  const roleLabel = currentUser ? ROLE_LABELS[currentUser.role] : '';
  const navItems = bottomTabsFor(role);
  const backTarget =
    role === 'ops'
      ? { path: '/agent', label: '返回今天' }
      : { path: '/agent?tab=tasks', label: role === 'patrol' ? '返回待办' : '返回告警' };
  const openCount = counts.pending + counts.active;
  const tabs: { id: MobileTab; label: string; count: number }[] = [
    { id: 'pending', label: '待处理', count: counts.pending },
    { id: 'active', label: '进行中', count: counts.active },
    { id: 'done', label: '已完成', count: counts.done },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <header className="relative shrink-0 overflow-hidden bg-primary px-4 pb-4 pt-4 text-primary-foreground">
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate(backTarget.path)}
              aria-label={backTarget.label}
              className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary-foreground/20 bg-primary-foreground/10 text-primary-foreground transition-colors active:bg-primary-foreground/20"
            >
              <ArrowLeft className="size-4.5" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold leading-tight">{backTarget.label}</p>
              <p className="mt-0.5 truncate text-[11px] text-primary-foreground/80">
                {roleLabel} · {isPatrol ? campusName : '全部校区'}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-2.5 py-1 text-[12px] tnum text-primary-foreground/85">
              {clock}
            </span>
            <span className="flex size-8 items-center justify-center rounded-full bg-primary-foreground/15 text-[13px] font-semibold text-primary-foreground">
              {currentUser?.name.slice(0, 1)}
            </span>
          </div>
        </div>
        <h1 className="font-display mt-4 text-[24px] font-semibold leading-tight">我的巡检任务</h1>
        <p className="mt-1 text-[13px] text-primary-foreground/80">
          {isPatrol && member
            ? `${member.name} · ${campusName} · ${
                openCount > 0 ? `还有 ${openCount} 条没做完` : '今天要做的都做完了'
              }`
            : isPatrol
              ? '当前账号没有绑定保安档案'
              : '查看并跟进保安的巡检任务'}
        </p>
      </header>

      <main ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-4">
        {isPatrol && !member ? (
          <div className="rounded-lg border border-border bg-card">
            <EmptyState
              icon={<UserRound className="size-5" />}
              title="没有找到你的保安档案"
              description="当前账号还没有绑定保安身份，任务和在岗提醒无法显示。请联系值班室或项目经理绑定后再试。"
              action={
                <Button asChild variant="outline" className="h-11 text-[15px]">
                  <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                    <Phone className="size-4" /> 打给值班室
                  </a>
                </Button>
              }
            />
          </div>
        ) : (
        <div className="space-y-4">
          <section className="rounded-lg border border-border bg-card p-4">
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
                <Button asChild variant="outline" className="h-11 rounded-md text-[15px]">
                  <Link to="/map">
                    <MapIcon className="size-4" /> 校园地图
                  </Link>
                </Button>
                <Button asChild variant="outline" className="h-11 rounded-md text-[15px]">
                  <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                    <Phone className="size-4" /> 打给值班室
                  </a>
                </Button>
              </div>
            ) : null}
          </section>

          {readOnly ? (
            <p className="rounded-lg border border-status-l2/40 bg-status-l2/10 px-3.5 py-3 text-[13px] leading-relaxed">
              现在是查看状态。接单、到场打卡、完成这些操作，要切到保安本人。
            </p>
          ) : null}

          {isPatrol
            ? myReminders.map((item) => (
                <section
                  key={item.id}
                  className={cn(
                    'rounded-lg border-2 bg-card p-4',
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
                              className="h-11 rounded-lg text-[15px]"
                              onClick={() => setOnDutyTarget(item)}
                            >
                              我在岗
                            </Button>
                            <Button
                              variant="outline"
                              className="h-11 rounded-lg text-[15px]"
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

          <div className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={cn(
                  'rounded-md px-2 py-2 text-[13px] font-medium transition-colors',
                  tab === item.id
                    ? 'bg-card text-foreground shadow-sm'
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
              <div className="rounded-lg border border-border bg-card">
                <EmptyState
                  icon={<CheckCircle2 className="size-5" />}
                  title="这里暂时没有任务"
                  description="值班室派了任务后会出现在这里，可以点上面的标签看其他任务。"
                />
              </div>
            )}
          </section>
        </div>
        )}
      </main>

      <nav
        className={cn(
          'grid shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]',
          navItems.length === 3 ? 'grid-cols-3' : 'grid-cols-4',
        )}
      >
        {navItems.map((item) => {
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
                'relative flex flex-col items-center gap-1 transition-colors',
                isPatrol ? 'py-3.5' : 'py-2.5',
                active ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <Icon className={isPatrol ? 'size-6' : 'size-5'} />
              <span className={cn('font-medium', isPatrol ? 'text-[15px]' : 'text-[11px]')}>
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
              className="h-11 text-[15px]"
              onClick={() => setAppealTarget(null)}
            >
              再想想
            </Button>
            <Button
              className="h-11 text-[15px]"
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

      <ConfirmAction
        open={onDutyTarget !== null}
        onOpenChange={(open) => {
          if (!open) setOnDutyTarget(null);
        }}
        title="确认你现在在岗？"
        description={onDutyTarget ? `${onDutyTarget.buildingName} · ${onDutyTarget.areaName}：确认后这条提醒关闭，不计考核。请确保你本人此刻在岗位上。` : ''}
        confirmText="我在岗，关闭提醒"
        onConfirm={() => {
          if (!onDutyTarget) return;
          guardRespond(onDutyTarget.id);
          setOnDutyTarget(null);
          toast.success('已确认在岗，提醒关闭，不计考核');
        }}
      />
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