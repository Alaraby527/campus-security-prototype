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
    <div className="space-y-4 rise sm:space-y-5">
      <PageHeader
        title="校园安全工作台"
        description={`${currentUser?.name ?? '学校安全负责人'} · ${
          currentUser?.roleLabel ?? '学校安全负责人'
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
          <div className="xl:hidden">
            <L3Banner event={l3Event} />
          </div>
          <LiveAlertsPanel events={visibleEvents} />
          <div
            className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-5"
            data-ai-section-type="card-stat"
          >
        <MetricCard
          to="/alerts"
          label="今日告警"
          value={metrics.todayCount}
          unit="条"
          hint={`误报不算 · 其中 ${metrics.l3Today} 条已自动拉响警报`}
          icon={<Siren className="size-3.5" />}
        />
        <MetricCard
          to="/alerts?status=active"
          label="待处置"
          value={metrics.pendingCount}
          unit="条"
          hint="还没处理完的，点开看列表"
          tone={metrics.pendingCount > 0 ? 'danger' : 'success'}
          icon={<TriangleAlert className="size-3.5" />}
        />
        <MetricCard
          to="/alerts?closed_today=1"
          label="已处理完"
          value={metrics.closedCount}
          unit="条"
          hint="今天已经处理好的，点开看"
          tone="success"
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
          label="平均反应时间"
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
          hint="从报警到有人开始处理，平均多久"
          icon={<Timer className="size-3.5" />}
          className="col-span-2 md:col-span-2 xl:col-span-1"
        />
          </div>

          <details className="fold-panel rounded-lg border border-border bg-card">
            <summary className="flex items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              <ChevronRight className="fold-chevron size-4 shrink-0 transition-transform" />
              更多统计：各校区情况 · 最近 7 天告警数
            </summary>
            <div className="space-y-4 border-t border-border p-3">
              <CampusStatusPanel
                campuses={
                  activeCampus
                    ? campuses.filter((campus) => campus.id === activeCampus.id)
                    : campuses
                }
                events={visibleEvents}
                devices={state.devices}
              />
              <TrendChartPanel events={visibleEvents} />
            </div>
          </details>
        </div>

        <aside className="space-y-4">
          <div className="hidden xl:block">
            <L3Banner event={l3Event} />
          </div>
          <QuickEntryPanel />
          <TodayTasksPanel tasks={openTasks} patrolMembers={patrolMembers} />
          <OnlinePatrolPanel patrolMembers={patrolMembers} />
          <p className="flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <span>在线保安 {onlineCount} 人待命</span>
          </p>
        </aside>
      </div>
    </div>
  );
};

const HomePage: React.FC = () => <DutyHomePage />;

export default HomePage;
