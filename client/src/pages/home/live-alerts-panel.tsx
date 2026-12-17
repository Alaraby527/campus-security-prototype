import React from 'react';
import { Link } from 'react-router-dom';
import { Siren } from 'lucide-react';

import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { canAccess } from '@/lib/role-access';
import { useAppStore } from '@/store/app-store';
import type { SecurityEvent } from '@/store/types';

import { clockOf, isActiveEvent } from './helpers';

interface LiveAlertsPanelProps {
  events: SecurityEvent[];
}

export const LiveAlertsPanel: React.FC<LiveAlertsPanelProps> = ({ events }) => {
  const { currentUser } = useAppStore();
  const role = currentUser?.role ?? 'duty';
  const canMonitor = canAccess(role, '/monitor');
  const canOperate = role === 'duty';
  const activeEvents = events.filter((event) => isActiveEvent(event.status));

  return (
    <Panel
      title="实时告警"
      subtitle="待确认 / 观察中 / 处置中，按触发时间倒序"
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
              <div className="flex items-start gap-3 px-4 py-3">
                <div className="flex flex-col items-start gap-1.5 pt-0.5">
                  <LevelBadge level={event.level} compact />
                  <StatusBadge status={event.status} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="truncate text-[13px] font-medium">
                      {event.buildingName} · {event.areaName}
                    </p>
                    <TypeTag type={event.type} />
                  </div>
                  <p className="mt-1 line-clamp-1 text-[11px] text-muted-foreground">
                    {event.triggerReason}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted-foreground">
                    <span className="tnum">{clockOf(event.createdAt)}</span>
                    <span aria-hidden>·</span>
                    <span className="truncate">{event.source}</span>
                    <span aria-hidden>·</span>
                    <span className="tnum">{event.floor}</span>
                  </div>
                </div>

                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <Link to={`/alerts?focus=${event.id}`}>{canOperate ? '处置' : '查看'}</Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title="当前无进行中的告警"
          description={
            canMonitor
              ? '全部事件均已闭环或标记误报。可前往实时监控查看各点位画面，或使用顶栏「模拟告警」演练处置流程。'
              : '全部事件均已闭环或标记误报。可前往告警中心查看历史事件与报告。'
          }
          icon={<Siren className="size-4" />}
          action={
            <Button asChild size="sm" variant="outline">
              <Link to={canMonitor ? '/monitor' : '/alerts'}>
                {canMonitor ? '进入实时监控' : '查看全部告警'}
              </Link>
            </Button>
          }
        />
      )}
    </Panel>
  );
};
