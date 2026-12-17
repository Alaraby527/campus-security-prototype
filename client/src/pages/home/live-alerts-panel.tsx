import React from 'react';
import { Link } from 'react-router-dom';
import { Siren } from 'lucide-react';

import { LevelBadge, TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { canAccess } from '@/lib/role-access';
import { useAppStore } from '@/store/app-store';
import type { SecurityEvent } from '@/store/types';

import { clockOf, isActiveEvent } from './helpers';

interface LiveAlertsPanelProps {
  events: SecurityEvent[];
  className?: string;
  bodyClassName?: string;
}

export const LiveAlertsPanel: React.FC<LiveAlertsPanelProps> = ({
  events,
  className,
  bodyClassName,
}) => {
  const { currentUser } = useAppStore();
  const role = currentUser?.role ?? 'safety';
  const canMonitor = canAccess(role, '/monitor');
  const canOperate = role === 'safety';
  const activeEvents = events.filter((event) => isActiveEvent(event.status));

  return (
    <Panel
      className={className}
      bodyClassName={bodyClassName}
      title="实时告警"
      subtitle="还没处理完的告警，新的排在最前面"
      extra={
        <>
          <span className="text-[11px] text-muted-foreground tnum">
            进行中 {activeEvents.length}
          </span>
          <Link
            to="/alerts"
            className="text-[11px] text-muted-foreground transition-colors hover:text-primary"
          >
            全部告警
          </Link>
        </>
      }
    >
      {activeEvents.length > 0 ? (
        <ul>
          {activeEvents.map((event) => (
            <li
              key={event.id}
              className="border-b border-border/60 transition-colors last:border-b-0 hover:bg-accent/40"
            >
              <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start sm:gap-3">
                <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-start sm:justify-start sm:pt-0.5">
                  <LevelBadge level={event.level} />
                  <Button asChild size="sm" variant="outline" className="shrink-0 sm:hidden">
                    <Link to={`/alerts?focus=${event.id}`}>{canOperate ? '处置' : '查看'}</Link>
                  </Button>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="text-[14px] font-medium leading-snug sm:text-[13px]">
                      {event.buildingName} · {event.areaName}
                    </p>
                    <TypeTag type={event.type} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground sm:line-clamp-1">
                    {event.level === 'L3'
                      ? '紧急告警，系统已自动拉响警报，请马上点开确认'
                      : event.level === 'L2'
                        ? '点开看看画面，确认是不是真的'
                        : '先记下来，有空再点开看看'}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-muted-foreground">
                    <span className="tnum">{clockOf(event.createdAt)}</span>
                  </div>
                </div>

                <Button asChild size="sm" variant="outline" className="hidden shrink-0 sm:inline-flex">
                  <Link to={`/alerts?focus=${event.id}`}>{canOperate ? '处置' : '查看'}</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="现在没有要处理的告警"
          description={
            canMonitor
              ? '全部告警都已经处理完了。想看看画面，可以去实时监控。'
              : '全部告警都已经处理完了，可以到告警中心看以前的记录。'
          }
          icon={<Siren className="size-4" />}
          action={
            <Button asChild size="sm" variant="outline">
              <Link to={canMonitor ? '/monitor' : '/alerts'}>
                {canMonitor ? '去看实时监控' : '看以前的告警'}
              </Link>
            </Button>
          }
        />
      )}
    </Panel>
  );
};
