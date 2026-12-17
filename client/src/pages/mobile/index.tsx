import React, { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Map as MapIcon,
  Phone,
  Siren,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader, Panel, EmptyState } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { DUTY_PHONE } from '@/store/demo-data';
import { TYPE_PLAIN } from '@/store/labels';
import type { GuardReminder, PatrolMember, PatrolTask } from '@/store/types';

import { CompleteSheet } from './complete-sheet';
import { TaskCard } from './task-card';

const WEEKDAYS: string[] = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const todayLabel = (): string => {
  const d = new Date();
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${WEEKDAYS[d.getDay()]}`;
};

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

const MOBILE_TABS = ['pending', 'active', 'done'] as const;
type MobileTab = (typeof MOBILE_TABS)[number];

const isMobileTab = (value: string): value is MobileTab =>
  (MOBILE_TABS as readonly string[]).includes(value);

const MobilePage: React.FC = () => {
  const {
    state,
    currentUser,
    patrolMembers,
    campuses,
    eventById,
    completeTask,
    switchUser,
    users,
    guardRespond,
    guardAppeal,
  } = useAppStore();
  const readOnly = currentUser?.role !== 'patrol';
  const patrolUser = users.find((user) => user.role === 'patrol');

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
  const [pendingComplete, setPendingComplete] = useState<PatrolTask | null>(null);
  const [appealTarget, setAppealTarget] = useState<GuardReminder | null>(null);
  const [appealReason, setAppealReason] = useState(APPEAL_REASONS[0]);
  const [appealNote, setAppealNote] = useState('');

  const member: PatrolMember = useMemo(() => {
    const matched = currentUser?.patrolMemberId
      ? patrolMembers.find((item: PatrolMember) => item.id === currentUser.patrolMemberId)
      : undefined;
    return matched ?? patrolMembers.find((item) => item.online) ?? patrolMembers[0];
  }, [currentUser?.patrolMemberId, patrolMembers]);

  const isPatrol = currentUser?.role === 'patrol';

  const myReminders = useMemo(
    () =>
      (state.guardReminders ?? []).filter(
        (item) =>
          item.guardName === member.name &&
          item.campusId === member.campusId &&
          (item.status === 'reminded' || item.status === 'appealed'),
      ),
    [state.guardReminders, member.name, member.campusId],
  );

  const campusName = useMemo(
    () => campuses.find((campus) => campus.id === member.campusId)?.shortName ?? member.campusId,
    [campuses, member.campusId],
  );

  const memberTasks: PatrolTask[] = useMemo(
    () =>
      state.tasks
        .filter((task: PatrolTask) => task.patrolId === member.id)
        .sort((a: PatrolTask, b: PatrolTask) => b.createdAt.localeCompare(a.createdAt)),
    [state.tasks, member.id],
  );

  const todays: PatrolTask[] = useMemo(
    () => memberTasks.filter((task: PatrolTask) => isToday(task.createdAt)),
    [memberTasks],
  );
  const showingHistory = todays.length === 0;
  const todayTasks: PatrolTask[] = useMemo(
    () =>
      showingHistory
        ? memberTasks.filter((task: PatrolTask) => task.status !== 'done')
        : todays,
    [showingHistory, memberTasks, todays],
  );

  const counts = useMemo(
    () => ({
      pending: todayTasks.filter((task: PatrolTask) => task.status === 'pending').length,
      active: todayTasks.filter(
        (task: PatrolTask) => task.status === 'accepted' || task.status === 'arrived',
      ).length,
      done: todayTasks.filter((task: PatrolTask) => task.status === 'done').length,
    }),
    [todayTasks],
  );

  const openCount = counts.pending + counts.active;
  const allDone = todayTasks.length > 0 && openCount === 0;

  const tabTasks: Record<MobileTab, PatrolTask[]> = useMemo(
    () => ({
      pending: todayTasks.filter((task: PatrolTask) => task.status === 'pending'),
      active: todayTasks.filter(
        (task: PatrolTask) => task.status === 'accepted' || task.status === 'arrived',
      ),
      done: todayTasks.filter((task: PatrolTask) => task.status === 'done'),
    }),
    [todayTasks],
  );

  const handleCompleteSubmit = (taskId: string, note: string): void => {
    const task = state.tasks.find((item: PatrolTask) => item.id === taskId);
    completeTask(taskId, note);
    setPendingComplete(null);
    setTab('done');
    toast.success(
      task?.eventId
        ? '任务已完成，这条告警也一起处理好了'
        : '巡检任务已完成，已经记下来了',
    );
  };

  const renderList = (items: PatrolTask[]): React.ReactNode =>
    items.length > 0 ? (
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((task: PatrolTask) => (
          <TaskCard
            key={task.id}
            task={task}
            event={task.eventId ? eventById(task.eventId) : undefined}
            onComplete={(target: PatrolTask) => setPendingComplete(target)}
            onAccepted={() => setTab('active')}
            readOnly={readOnly}
          />
        ))}
      </div>
    ) : (
      <EmptyState
        title="这里暂时没有任务"
        description="值班室派了任务后会出现在这里，可以点上面的标签看其他任务。"
        icon={<ClipboardList className="size-4" />}
      />
    );

  return (
    <div className="space-y-5 rise">
      <PageHeader
        title={isPatrol ? '我的巡检任务' : '巡检任务'}
        description={
          isPatrol
            ? `${member.name} · ${campusName} · ${
                openCount > 0 ? `还有 ${openCount} 条没做完` : '今天要做的都做完了'
              }`
            : '保安要做的任务都在这里，电脑上也能看、能操作。'
        }
      >
        {isPatrol ? (
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/map">
                <MapIcon />
                校园地图
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                <Phone />
                打给值班室
              </a>
            </Button>
          </>
        ) : (
          <>
            <Button asChild variant="outline" size="sm">
              <Link to="/alerts">
                <Siren />
                返回告警中心
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link to="/">
                <ArrowLeft />
                返回工作台
              </Link>
            </Button>
          </>
        )}
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-3">
          <Panel>
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-primary/35 bg-primary/10 text-primary">
                  <UserRound className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-semibold leading-tight">
                    {member.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          member.online ? 'bg-status-online' : 'bg-status-offline',
                        )}
                      />
                      {member.online ? '在岗' : '不在岗'}
                    </span>
                    <span className="tnum">{member.phone}</span>
                  </p>
                </div>
              </div>

              <div className="space-y-1 rounded-md border border-border/70 bg-muted/30 px-3 py-2 text-[14px]">
                <p className="font-medium">
                  {campusName} · {member.zone}
                </p>
                <p className="text-muted-foreground tnum">
                  {todayLabel()} · {showingHistory ? '之前的任务' : '今天的任务'} {todayTasks.length} 条
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-md border border-border/70 bg-background/50 px-2 py-2">
                  <p className="text-[24px] font-semibold leading-none text-status-l2 tnum">
                    {counts.pending}
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">待处理</p>
                </div>
                <div className="rounded-md border border-border/70 bg-background/50 px-2 py-2">
                  <p className="text-[24px] font-semibold leading-none text-info tnum">
                    {counts.active}
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">进行中</p>
                </div>
                <div className="rounded-md border border-border/70 bg-background/50 px-2 py-2">
                  <p className="text-[24px] font-semibold leading-none text-status-closed tnum">
                    {counts.done}
                  </p>
                  <p className="mt-1 text-[13px] text-muted-foreground">已完成</p>
                </div>
              </div>
            </div>
          </Panel>

          {readOnly ? (
            <div className="space-y-2 rounded-lg border border-status-l2/40 bg-status-l2/10 p-3 text-[14px] leading-relaxed">
              <p>现在是查看状态。开始处理、到场打卡、完成这些操作，要切到保安本人。</p>
              {patrolUser ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-10 w-full text-[15px]"
                  onClick={() => switchUser(patrolUser.id)}
                >
                  切换为保安 · {patrolUser?.name ?? '李卫东'}
                </Button>
              ) : null}
            </div>
          ) : null}

          {allDone ? (
            <div className="flex items-start gap-2 rounded-lg border border-status-online/35 bg-status-online/10 p-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-status-online" />
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-status-online">今天的任务都做完了</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                  做完的任务已经传回值班室。
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          {isPatrol
            ? myReminders.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'rounded-xl border-2 p-4',
                    item.status === 'reminded'
                      ? 'border-status-l2 bg-status-l2/10'
                      : 'border-info/40 bg-info/10',
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    <BellRing className="mt-0.5 size-5 shrink-0 text-status-l2" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] font-semibold leading-snug">
                        {item.status === 'reminded'
                          ? `系统提醒：${TYPE_PLAIN[item.type]}`
                          : '已申请异议，等队长复核'}
                      </p>
                      <p className="mt-1 text-[14px] text-muted-foreground">
                        {item.buildingName} · {item.areaName} · {timeOf(item.createdAt)}
                      </p>
                      {item.status === 'reminded' ? (
                        <>
                          <p className="mt-1.5 text-[14px] leading-relaxed">
                            请点下面按钮说明情况；
                            {item.appealDeadline
                              ? `${timeOf(item.appealDeadline)} 前可申请异议，`
                              : ''}
                            超时才会往上报告。
                          </p>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <Button
                              className="h-12 text-[16px]"
                              onClick={() => {
                                guardRespond(item.id);
                                toast.success('已确认在岗，提醒关闭，不计考核');
                              }}
                            >
                              我在岗
                            </Button>
                            <Button
                              variant="outline"
                              className="h-12 text-[16px]"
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
                        <p className="mt-1.5 text-[14px] leading-relaxed">
                          原因：{item.appealReason}
                          {item.appealNote ? `（${item.appealNote}）` : ''}
                          <br />
                          队长复核前暂不上报，也不计考核。
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))
            : null}

          <Tabs
            value={tab}
            onValueChange={(value: string) => {
              if (isMobileTab(value)) setTab(value);
            }}
            className="gap-3"
          >
            <TabsList className="h-11 w-full bg-muted/60">
              <TabsTrigger value="pending" className="text-[15px]">
                待处理 <span className="text-[13px] tnum">{counts.pending}</span>
              </TabsTrigger>
              <TabsTrigger value="active" className="text-[15px]">
                进行中 <span className="text-[13px] tnum">{counts.active}</span>
              </TabsTrigger>
              <TabsTrigger value="done" className="text-[15px]">
                已完成 <span className="text-[13px] tnum">{counts.done}</span>
              </TabsTrigger>
            </TabsList>
            <TabsContent value="pending">{renderList(tabTasks.pending)}</TabsContent>
            <TabsContent value="active">{renderList(tabTasks.active)}</TabsContent>
            <TabsContent value="done">{renderList(tabTasks.done)}</TabsContent>
          </Tabs>
        </div>
      </div>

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

export default MobilePage;