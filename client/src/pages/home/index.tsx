import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  CircleCheck,
  Cctv,
  Siren,
  Timer,
  TriangleAlert,
} from 'lucide-react';

import { MetricCard } from '@/components/security/metric-card';
import { PageHeader } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';
import type { SecurityEvent } from '@/store/types';

import { CampusStatusPanel } from './campus-status-panel';
import { L3Banner, OnlinePatrolPanel, TodayTasksPanel } from './duty-rail';
import { isActiveEvent } from './helpers';
import { LiveAlertsPanel } from './live-alerts-panel';
import { QuickEntryPanel } from './quick-entry';
import { SafetyHomePage } from './safety-home';
import { TrendChartPanel } from './trend-chart';

const DutyHomePage: React.FC = () => {
  const {
    state,
    currentUser,
    metrics,
    visibleEvents,
    campuses,
    patrolMembers,
    activeCampus,
  } = useAppStore();

  const l3Event = useMemo<SecurityEvent | undefined>(
    () =>
      visibleEvents.find(
        (event) => event.level === 'L3' && isActiveEvent(event.status),
      ),
    [visibleEvents],
  );

  const openTasks = useMemo(
    () =>
      state.tasks.filter(
        (task) =>
          task.status !== 'done' &&
          (state.activeCampusId === 'all' || task.campusId === state.activeCampusId),
      ),
    [state.tasks, state.activeCampusId],
  );

  const onlineCount = patrolMembers.filter((member) => member.online).length;

  return (
    <div className="space-y-5 rise">
      <PageHeader
        title="安全值守工作台"
        description={`${currentUser?.name ?? '值班员'} · ${
          currentUser?.roleLabel ?? '监控中心值班员'
        }｜${activeCampus?.name ?? '全部校区'} · 今天 ${metrics.todayCount} 条告警，还有 ${
          metrics.pendingCount
        } 条没处理完`}
      >
        <span className="hidden items-center gap-1.5 rounded-sm border border-border/70 bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-status-online" />
          值守中
        </span>
        <Button asChild variant="outline" size="sm">
          <Link to="/alerts">
            告警中心
            <ArrowRight />
          </Link>
        </Button>
      </PageHeader>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="space-y-4">
          <LiveAlertsPanel events={visibleEvents} />
      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
        data-ai-section-type="card-stat"
      >
        <MetricCard
          label="今日告警"
          value={metrics.todayCount}
          unit="条"
          hint={`不含误报 · 其中 L3 自动处置 ${metrics.l3Today} 条`}
          icon={<Siren className="size-3.5" />}
        />
        <MetricCard
          label="待处置"
          value={metrics.pendingCount}
          unit="条"
          hint="待确认 / 观察中 / 处置中"
          accent
          icon={<TriangleAlert className="size-3.5" />}
        />
        <MetricCard
          label="已闭环"
          value={metrics.closedCount}
          unit="条"
          hint="今日已消警与已闭环"
          icon={<CircleCheck className="size-3.5" />}
        />
        <MetricCard
          label="在线设备"
          value={metrics.onlineDeviceCount}
          unit={`/ ${metrics.totalDeviceCount}`}
          hint={`在线率 ${
            metrics.totalDeviceCount > 0
              ? Math.round(
                  (metrics.onlineDeviceCount / metrics.totalDeviceCount) * 100,
                )
              : 0
          }%`}
          icon={<Cctv className="size-3.5" />}
        />
        <MetricCard
          label="平均首次干预"
          value={
            metrics.avgFirstActionMinutes != null &&
            metrics.avgFirstActionMinutes < 1
              ? Math.round(metrics.avgFirstActionMinutes * 60)
              : (metrics.avgFirstActionMinutes ?? '—')
          }
          unit={
            metrics.avgFirstActionMinutes != null &&
            metrics.avgFirstActionMinutes < 1
              ? '秒'
              : '分钟'
          }
          hint="从触发到首次处置动作"
          icon={<Timer className="size-3.5" />}
        />
      </div>

          <details className="fold-panel rounded-lg border border-border bg-card">
            <summary className="flex items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              <ChevronRight className="fold-chevron size-4 shrink-0 transition-transform" />
              更多统计：各校区状态 · 7 日告警趋势
            </summary>
            <div className="space-y-4 border-t border-border p-3">
              <CampusStatusPanel
                campuses={campuses}
                events={visibleEvents}
                devices={state.devices}
              />
              <TrendChartPanel events={visibleEvents} />
            </div>
          </details>
        </div>

        <aside className="space-y-4">
          <L3Banner event={l3Event} />
          <QuickEntryPanel />
          <TodayTasksPanel tasks={openTasks} patrolMembers={patrolMembers} />
          <OnlinePatrolPanel patrolMembers={patrolMembers} />
          <p className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <span>在线巡检保安 {onlineCount} 人待命</span>
          </p>
        </aside>
      </div>
    </div>
  );
};

const HomePage: React.FC = () => {
  const { currentUser } = useAppStore();
  if (currentUser?.role === 'safety') {
    return <SafetyHomePage />;
  }
  return <DutyHomePage />;
};

export default HomePage;
