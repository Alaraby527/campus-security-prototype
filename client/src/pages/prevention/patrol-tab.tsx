import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, Inbox, Plus, Smartphone } from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { PatrolTask } from '@/store/types';

import InspectionDialog from './inspection-dialog';
import { formatDateTime } from './risk';

const TASK_STATUS: Record<
  PatrolTask['status'],
  { label: string; className: string }
> = {
  pending: {
    label: '待处理',
    className: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  },
  accepted: {
    label: '处理中',
    className: 'border-info/40 bg-info/10 text-info',
  },
  arrived: {
    label: '已到场',
    className: 'border-primary/40 bg-primary/10 text-primary',
  },
  done: {
    label: '已完成',
    className: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
  },
};

const KIND_LABELS: Record<PatrolTask['kind'], string> = {
  alarm: '告警任务',
  inspection: '巡检任务',
};

const ACTION_LABELS: Record<PatrolTask['status'], string> = {
  pending: '开始处理',
  accepted: '到场打卡',
  arrived: '完成处置',
  done: '已完成',
};

const PatrolTab: React.FC = () => {
  const {
    state,
    patrolMembers,
    currentUser,
    acceptTask,
    arriveTask,
    completeTask,
  } = useAppStore();
  const { tasks, activeCampusId } = state;

  const scopedTasks = useMemo(
    () =>
      (activeCampusId === 'all'
        ? tasks
        : tasks.filter((task) => task.campusId === activeCampusId)
      )
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [tasks, activeCampusId],
  );

  const [inspectionOpen, setInspectionOpen] = useState<boolean>(false);
  const openTasks = scopedTasks.filter((task) => task.status !== 'done');
  const doneTasks = scopedTasks.filter((task) => task.status === 'done');
  const previewTasks = openTasks.slice(0, 2);

  const memberName = (patrolId: string): string =>
    patrolMembers.find((member) => member.id === patrolId)?.name ?? '未指派';

  const advanceTask = (task: PatrolTask): void => {
    if (task.status === 'pending') {
      acceptTask(task.id);
      toast.success(`${task.id} 已开始处理`, {
        description: `${memberName(task.patrolId)} 开始前往 ${task.location}`,
      });
      return;
    }
    if (task.status === 'accepted') {
      arriveTask(task.id);
      toast.success(`${task.id} 已到场打卡`, {
        description: `${task.location} 到场时间已写入事件时间线`,
      });
      return;
    }
    completeTask(task.id);
    toast.success(`${task.id} 处置完成`, {
      description: task.eventId
        ? '关联事件已同步置为消警'
        : '巡检任务已完成，记录已归档',
    });
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <InspectionDialog open={inspectionOpen} onOpenChange={setInspectionOpen} />
      <Panel
        title="巡检任务"
        subtitle="告警派单与日常巡检任务，按创建时间倒序"
        extra={
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-muted-foreground tnum">
              已完成 {doneTasks.length}/{scopedTasks.length} · 未完成 {openTasks.length}
            </span>
            <Button size="sm" onClick={() => setInspectionOpen(true)}>
              <Plus className="size-3.5" />
              新建巡检
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        {scopedTasks.length === 0 ? (
          <EmptyState
            title="暂无任务"
            description={
              currentUser?.role === 'duty'
                ? '告警确认后可在告警中心向巡检保安派单，派单会立即出现在这里与移动端。'
                : '当前暂无进行中的巡检任务，可前往告警中心查看事件处置进度。'
            }
            icon={<Inbox className="size-4" />}
            action={
              <Button asChild variant="outline" size="sm">
                <Link to="/alerts">
                  {currentUser?.role === 'duty' ? '去告警中心派单' : '去告警中心查看'}
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {scopedTasks.map((task) => {
              const status = TASK_STATUS[task.status];
              return (
                <li
                  key={task.id}
                  className="px-4 py-3 transition-colors duration-150 hover:bg-accent/30"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground tnum">
                      {task.id}
                    </span>
                    <span className="rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      {KIND_LABELS[task.kind]}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                        task.priority === 'high'
                          ? 'border-status-l3/40 bg-status-l3/12 text-status-l3'
                          : 'border-border bg-muted/60 text-muted-foreground',
                      )}
                    >
                      {task.priority === 'high' ? '高优' : '常规'}
                    </span>
                    <span
                      className={cn(
                        'ml-auto inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                        status.className,
                      )}
                    >
                      {status.label}
                    </span>
                  </div>
                  <p className="mt-1.5 truncate text-[13px] font-medium">
                    {task.title}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                    <span className="truncate">地点 {task.location}</span>
                    <span>负责人 {memberName(task.patrolId)}</span>
                    <span className="tnum">
                      创建 {formatDateTime(task.createdAt)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="移动端预览"
        subtitle="巡检保安手机端前 2 条未完成任务"
        bodyClassName="p-4"
      >
        <div className="mx-auto w-full max-w-[300px] rounded-[26px] border border-border bg-background p-2">
          <div className="overflow-hidden rounded-[20px] border border-border bg-card">
            <div className="flex items-center justify-between border-b border-border px-3 py-2">
              <span className="flex items-center gap-1.5 text-[11px] font-medium">
                <Smartphone className="size-3.5 text-primary" />
                巡检移动端
              </span>
              <span className="text-[10px] text-muted-foreground tnum">
                {currentUser?.name ?? '未登录'}
              </span>
            </div>

            {previewTasks.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <p className="text-[12px] font-medium">暂无待办任务</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  派单后会实时推送到移动端
                </p>
              </div>
            ) : (
              <div className="space-y-2 p-3">
                {previewTasks.map((task) => (
                  <div
                    key={task.id}
                    className="rounded-md border border-border bg-background/60 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-muted-foreground tnum">
                        {task.id}
                      </span>
                      <span
                        className={cn(
                          'rounded-sm border px-1 py-0.5 text-[10px]',
                          TASK_STATUS[task.status].className,
                        )}
                      >
                        {TASK_STATUS[task.status].label}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[12px] font-medium">
                      {task.title}
                    </p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {task.location}
                    </p>
                    <Button
                      size="sm"
                      className="mt-2 w-full text-[11px]"
                      variant={task.status === 'arrived' ? 'default' : 'outline'}
                      onClick={() => advanceTask(task)}
                    >
                      {ACTION_LABELS[task.status]}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-border p-3">
              <Button asChild variant="outline" size="sm" className="w-full text-[11px]">
                <Link to="/mobile">
                  <ClipboardList className="size-3.5" />
                  打开完整移动端
                </Link>
              </Button>
            </div>
          </div>
        </div>
        <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-foreground">
          响应处理、到场打卡、完成处置会同步写入任务状态与事件时间线。
        </p>
      </Panel>
    </div>
  );
};

export default PatrolTab;
