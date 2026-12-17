import React, { useCallback, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Cctv,
  Radio,
  Siren,
  UserRound,
} from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader, Panel, EmptyState } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { canAccess } from '@/lib/role-access';
import { useAppStore } from '@/store/app-store';
import type { PatrolMember, PatrolTask } from '@/store/types';

import { CompleteSheet } from './complete-sheet';
import { PhoneFrame } from './phone-frame';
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

const MOBILE_TABS = ['pending', 'active', 'done'] as const;
type MobileTab = (typeof MOBILE_TABS)[number];

const isMobileTab = (value: string): value is MobileTab =>
  (MOBILE_TABS as readonly string[]).includes(value);

const FLOW_STEPS: { label: string; text: string }[] = [
  { label: '开始处理', text: 'PC 端派单后即时同步至手机' },
  { label: '到场打卡', text: '写入事件时间线「到场」节点' },
  { label: '拍照 / 语音', text: '回传现场照片与语音转写（演示数据）' },
  { label: '处置完成', text: '告警事件同步消警并闭环，PC 端可见' },
];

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

  const member: PatrolMember = useMemo(() => {
    const matched = currentUser?.patrolMemberId
      ? patrolMembers.find((item: PatrolMember) => item.id === currentUser.patrolMemberId)
      : undefined;
    return matched ?? patrolMembers.find((item: PatrolMember) => item.online) ?? patrolMembers[0];
  }, [currentUser?.patrolMemberId, patrolMembers]);

  const isPatrol = currentUser?.role === 'patrol';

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
        ? '任务已处置完成，关联事件已同步消警'
        : '巡检任务已完成，记录已归档',
    );
  };

  const renderList = (items: PatrolTask[]): React.ReactNode =>
    items.length > 0 ? (
      <div className="space-y-2">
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
        title="该状态下暂无任务"
        description="PC 端派单后会实时出现在这里，可切换上方标签查看其他状态。"
        icon={<ClipboardList className="size-4" />}
      />
    );

  return (
    <div className="space-y-5">
      {isPatrol ? (
        <PageHeader
          title="我的巡检任务"
          description={`${currentUser?.name ?? '巡检保安'} · ${currentUser?.roleLabel ?? '巡检保安'}｜${campusName} · 待处理 ${counts.pending} 条，进行中 ${counts.active} 条`}
        />
      ) : (
        <PageHeader
          title="巡检移动端 · 保安视角"
          description="手机框内为巡检保安 App 界面；响应处理、到场、拍照、语音与处置完成均写入同一份演示数据。"
        >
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
        </PageHeader>
      )}

      <div className="flex flex-col items-center gap-5 lg:flex-row lg:items-start lg:justify-center">
        <PhoneFrame>
          <div className="space-y-3 p-3">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-start gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary/35 bg-primary/10 text-primary">
                  <UserRound className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-medium leading-tight">
                    {member.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          member.online ? 'bg-status-online' : 'bg-status-offline',
                        )}
                      />
                      {member.online ? '在线' : '离线'}
                    </span>
                    <span className="tnum">{member.phone}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[10px] text-muted-foreground/80">
                    {campusName} · {member.zone}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p
                    className={cn(
                      'text-[18px] leading-none tnum',
                      openCount > 0 ? 'text-status-l2' : 'text-status-online',
                    )}
                  >
                    {openCount}
                  </p>
                  <p className="mt-1 text-[10px] text-muted-foreground">未完成</p>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-border/70 pt-2 text-[10px] text-muted-foreground tnum">
                <span>{todayLabel()}</span>
                <span>
                  {showingHistory ? '历史未完成' : '今日任务'} {todayTasks.length} 条
                </span>
              </div>
            </div>

            <p className="flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/40 px-2.5 py-1.5 text-[10px] leading-relaxed text-muted-foreground">
              <Radio className="size-3 shrink-0 text-primary" />
              状态与 PC 端告警中心实时同步
            </p>

            {readOnly ? (
              <div className="space-y-2 rounded-md border border-status-l2/40 bg-status-l2/10 p-2.5 text-[11px] leading-relaxed">
                <p>当前为只读预览：开始处理、到场与处置只能由巡检保安本人操作。</p>
                {patrolUser ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={() => switchUser(patrolUser.id)}
                  >
                    切换为巡检保安 · {patrolUser.name}
                  </Button>
                ) : null}
              </div>
            ) : null}

            {allDone ? (
              <div className="flex items-start gap-2 rounded-lg border border-status-online/35 bg-status-online/10 p-3">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-status-online" />
                <div className="min-w-0">
                  <p className="text-[12px] font-medium text-status-online">今日任务已全部完成</p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                    所有派单已处置并回传，事件时间线同步至 PC 端告警中心。
                  </p>
                </div>
              </div>
            ) : null}

            <Tabs
              value={tab}
              onValueChange={(value: string) => {
                if (isMobileTab(value)) setTab(value);
              }}
              className="gap-2"
            >
              <TabsList className="w-full bg-muted/60">
                <TabsTrigger value="pending" className="text-[12px]">
                  待处理
                  <span className="text-[10px] tnum">{counts.pending}</span>
                </TabsTrigger>
                <TabsTrigger value="active" className="text-[12px]">
                  进行中
                  <span className="text-[10px] tnum">{counts.active}</span>
                </TabsTrigger>
                <TabsTrigger value="done" className="text-[12px]">
                  已完成
                  <span className="text-[10px] tnum">{counts.done}</span>
                </TabsTrigger>
              </TabsList>
              <TabsContent value="pending">{renderList(tabTasks.pending)}</TabsContent>
              <TabsContent value="active">{renderList(tabTasks.active)}</TabsContent>
              <TabsContent value="done">{renderList(tabTasks.done)}</TabsContent>
            </Tabs>

            <p className="pb-1 text-center text-[9px] text-muted-foreground/60 tnum">
              校园安防 · 巡检端 · 演示数据同步
            </p>
          </div>
        </PhoneFrame>

        {!isPatrol ? (
        <div className="w-full max-w-[360px] space-y-3">
          <Panel title="PC 端 ↔ 移动端" subtitle="同一份演示数据，无需刷新">
            <div className="space-y-3 p-4">
              <p className="text-[13px] leading-relaxed">
                PC 端派单后任务会实时出现在这里。
              </p>
              <ol className="space-y-2">
                {FLOW_STEPS.map((step, index) => (
                  <li key={step.label} className="flex items-start gap-2">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border border-border bg-muted/60 text-[10px] text-muted-foreground tnum">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12px] leading-tight">{step.label}</p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-muted-foreground">
                        {step.text}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="rounded-md border border-border/70 bg-muted/40 p-2.5 text-[11px] leading-relaxed text-muted-foreground">
                任务状态来自同一 store：开始处理、到场、处置完成都会在 PC 端告警中心的事件时间线中出现对应节点。
              </p>
            </div>
          </Panel>

          <Panel title="快捷入口" subtitle="从移动端回到值守视图">
            <div className="flex flex-col gap-2 p-4">
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link to="/alerts">
                  <Siren />
                  告警中心 · 查看事件时间线
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="justify-start">
                <Link to="/">
                  <ArrowLeft />
                  工作台 · 今日值守概览
                </Link>
              </Button>
              {canAccess(currentUser?.role ?? 'duty', '/monitor') ? (
                <Button asChild variant="ghost" size="sm" className="justify-start">
                  <Link to="/monitor">
                    <Cctv />
                    实时监控 · IOC 大屏
                  </Link>
                </Button>
              ) : null}
            </div>
          </Panel>
        </div>
        ) : null}
      </div>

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
