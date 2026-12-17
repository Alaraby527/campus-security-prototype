import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CircleCheck,
  FileText,
  ShieldAlert,
  Siren,
  Timer,
} from 'lucide-react';

import { MetricCard } from '@/components/security/metric-card';
import { PageHeader, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';

import { CampusStatusPanel } from './campus-status-panel';
import { LiveAlertsPanel } from './live-alerts-panel';
import { QuickEntryPanel } from './quick-entry';
import { TrendChartPanel } from './trend-chart';

const REPORT_TYPE_LABEL: Record<string, string> = {
  weekly: '周报',
  monthly: '月报',
  drill: '演练复盘',
};

export const SafetyHomePage: React.FC = () => {
  const {
    state,
    currentUser,
    metrics,
    visibleEvents,
    campuses,
    activeCampus,
  } = useAppStore();

  const overview = useMemo(() => {
    const now = new Date();
    const monthEvents = visibleEvents.filter((event) => {
      const d = new Date(event.createdAt);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    });
    const closed = visibleEvents.filter(
      (event) => event.status === 'cleared' || event.status === 'closed',
    ).length;
    const closeRate = visibleEvents.length
      ? Math.round((closed / visibleEvents.length) * 100)
      : 0;
    const drills = state.drills.filter(
      (drill) =>
        state.activeCampusId === 'all' || drill.campusId === state.activeCampusId,
    );
    const plans = state.plans.filter(
      (plan) =>
        state.activeCampusId === 'all' || plan.campusId === state.activeCampusId,
    );
    const reports = state.reports
      .filter(
        (report) =>
          state.activeCampusId === 'all' ||
          report.campusId === state.activeCampusId ||
          report.campusId === 'all',
      )
      .slice()
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 4);
    return {
      monthEvents: monthEvents.length,
      closeRate,
      drills: drills.length,
      plans: plans.length,
      reports,
    };
  }, [state.drills, state.plans, state.reports, state.activeCampusId, visibleEvents]);

  return (
    <div className="space-y-5 rise">
      <PageHeader
        title="安全管理总览"
        description={`${currentUser?.name ?? '安全负责人'} · ${
          currentUser?.roleLabel ?? '学校安全负责人'
        }｜${activeCampus?.name ?? '全部校区'} · 本月 ${overview.monthEvents} 条事件，闭环率 ${
          overview.closeRate
        }%`}
      >
        <Button asChild variant="outline" size="sm">
          <Link to="/prevention">
            预防中心
            <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="sm">
          <Link to="/prevention?tab=reports">
            安全报告
            <FileText />
          </Link>
        </Button>
      </PageHeader>

      <div
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"
        data-ai-section-type="card-stat"
      >
        <MetricCard
          label="本月事件"
          value={overview.monthEvents}
          unit="条"
          hint="含各等级告警"
          accent
          icon={<Siren className="size-3.5" />}
        />
        <MetricCard
          to="/alerts?status=active"
          label="待确认 / 处置中"
          value={metrics.pendingCount}
          unit="条"
          hint="需要关注的事件，点开看列表"
          icon={<ShieldAlert className="size-3.5" />}
        />
        <MetricCard
          label="闭环率"
          value={overview.closeRate}
          unit="%"
          hint={`已消警 ${metrics.closedCount} 条`}
          icon={<CircleCheck className="size-3.5" />}
        />
        <MetricCard
          label="演练 / 预案"
          value={`${overview.drills} / ${overview.plans}`}
          hint="演练场次 / 预案条数"
          icon={<BookOpen className="size-3.5" />}
        />
        <MetricCard
          label="平均首次干预"
          value={metrics.avgFirstActionMinutes}
          unit="分钟"
          hint="从触发到首次处置"
          icon={<Timer className="size-3.5" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="space-y-4">
          <LiveAlertsPanel events={visibleEvents} />
          <TrendChartPanel events={visibleEvents} />
          <CampusStatusPanel
            campuses={campuses}
            events={state.events}
            devices={state.devices}
          />
        </div>

        <aside className="space-y-4">
          <QuickEntryPanel />
          <Panel
            title="最近安全报告"
            subtitle="周报 / 月报 / 演练复盘"
            extra={
              <Link
                to="/prevention?tab=reports"
                className="text-[11px] text-primary hover:underline"
              >
                全部
              </Link>
            }
          >
            <ul className="divide-y divide-border">
              {overview.reports.map((report) => (
                <li key={report.id}>
                  <Link
                    to="/prevention?tab=reports"
                    className="block px-4 py-3 transition-colors hover:bg-accent/60"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {REPORT_TYPE_LABEL[report.type] ?? '报告'}
                      </span>
                      <span className="truncate text-[12px] font-medium">
                        {report.title}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[10px] text-muted-foreground">
                      {report.period}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
          <p className="flex items-center justify-between gap-2 px-1 text-[10px] text-muted-foreground">
            <span>负责人视图 · 关注风险、演练与闭环</span>
          </p>
        </aside>
      </div>
    </div>
  );
};
