import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, ShieldCheck, Siren, UserRound } from 'lucide-react';

import { LevelBadge } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import type { PatrolMember, PatrolTask, SecurityEvent } from '@/store/types';

interface L3BannerProps {
  event?: SecurityEvent;
}

export const L3Banner: React.FC<L3BannerProps> = ({ event }) => {
  if (!event) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2.5 text-[11px] text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0 text-status-online" />
        当前没有紧急告警
      </div>
    );
  }

  return (
    <Link
      to={`/alerts?focus=${event.id}`}
      className="flex items-start gap-2.5 rounded-lg border border-status-l3/40 bg-status-l3/[0.08] p-3 transition-colors hover:border-status-l3/70 hover:bg-status-l3/[0.12]"
    >
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-sm border border-status-l3/40 bg-status-l3/15 text-status-l3">
        <Siren className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <LevelBadge level="L3" compact />
          <span className="text-[12px] text-status-l3">紧急告警，正在处理中，点一下去处理</span>
        </span>
        <span className="mt-1 block truncate text-[13px] font-medium">
          {event.buildingName} · {event.areaName}
        </span>
        <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">
          点开看看画面，马上确认
        </span>
      </span>
      <ArrowRight className="mt-1 size-4 shrink-0 text-status-l3" />
    </Link>
  );
};

const TASK_STATUS_STYLES: Record<
  PatrolTask['status'],
  { label: string; className: string }
> = {
  pending: {
    label: '待处理',
    className: 'border-status-pending/40 bg-status-pending/10 text-status-pending',
  },
  accepted: {
    label: '处理中',
    className: 'border-info/40 bg-info/10 text-info',
  },
  arrived: {
    label: '已到场',
    className: 'border-status-online/40 bg-status-online/10 text-status-online',
  },
  done: {
    label: '已完成',
    className: 'border-border bg-muted text-muted-foreground',
  },
};

interface TodayTasksPanelProps {
  tasks: PatrolTask[];
  patrolMembers: PatrolMember[];
  className?: string;
  bodyClassName?: string;
}

export const TodayTasksPanel: React.FC<TodayTasksPanelProps> = ({
  tasks,
  patrolMembers,
  className,
  bodyClassName,
}) => (
  <Panel
    className={className}
    bodyClassName={bodyClassName}
    title="今日巡检任务"
    subtitle="还没做完的任务，和负责的人"
    extra={
      <span className="text-[11px] text-muted-foreground tnum">{tasks.length} 项</span>
    }
  >
    {tasks.length > 0 ? (
      <ul>
        {tasks.map((task) => {
          const owner = patrolMembers.find((member) => member.id === task.patrolId);
          const status = TASK_STATUS_STYLES[task.status];
          return (
            <li
              key={task.id}
              className="border-b border-border/60 px-4 py-2.5 transition-colors last:border-b-0 hover:bg-accent/40"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 flex-1 truncate text-[12px] font-medium">
                  {task.title}
                </p>
                <span
                  className={cn(
                    'shrink-0 rounded-sm border px-1.5 py-0.5 text-[10px]',
                    status.className,
                  )}
                >
                  {status.label}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <UserRound className="size-3" />
                  {owner?.name ?? '待指派'}
                </span>
                <span aria-hidden>·</span>
                <span className="truncate">{task.location}</span>
              </div>
            </li>
          );
        })}
      </ul>
    ) : (
      <EmptyState
        title="今日巡检任务已完成"
        description="现在没有没做完的任务。"
        icon={<ClipboardList className="size-4" />}
      />
    )}
  </Panel>
);

interface OnlinePatrolPanelProps {
  patrolMembers: PatrolMember[];
  className?: string;
  bodyClassName?: string;
}

export const OnlinePatrolPanel: React.FC<OnlinePatrolPanelProps> = ({
  patrolMembers,
  className,
  bodyClassName,
}) => {
  const onlineMembers = patrolMembers.filter((member) => member.online);

  return (
    <Panel
      className={className}
      bodyClassName={bodyClassName}
      title="在线保安"
      subtitle="现在在岗、能派去现场的保安"
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          {onlineMembers.length}/{patrolMembers.length}
        </span>
      }
    >
      {onlineMembers.length > 0 ? (
        <ul>
          {onlineMembers.map((member) => (
            <li
              key={member.id}
              className="flex items-center gap-2.5 border-b border-border/60 px-4 py-2.5 transition-colors last:border-b-0 hover:bg-accent/40"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] text-primary">
                {member.name.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium">{member.name}</p>
                <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                  {member.zone}
                </p>
              </div>
              <span className="shrink-0 text-[10px] text-muted-foreground tnum">
                {member.phone}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="暂无在线保安"
          description="现在没有在岗的保安，派单前先问一下班组。"
          icon={<ShieldCheck className="size-4" />}
        />
      )}
    </Panel>
  );
};
