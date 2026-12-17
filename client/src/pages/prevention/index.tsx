import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle,
  ClipboardList,
  Clock,
  Database,
  FileText,
  LayoutGrid,
  ShieldAlert,
} from 'lucide-react';

import { MetricCard } from '@/components/security/metric-card';
import { PageHeader } from '@/components/security/page-header';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAppStore } from '@/store/app-store';

import DrillTab from './drill-tab';
import PatrolTab from './patrol-tab';
import PlansTab from './plans-tab';
import ReportsTab from './reports-tab';
import RiskHeatmapTab from './risk-heatmap-tab';
import SamplesTab from './samples-tab';
import TimingTab from './timing-tab';
import { isSameMonth, percent } from './risk';

const TAB_KEYS = [
  'risk',
  'timing',
  'patrol',
  'drill',
  'plans',
  'samples',
  'reports',
] as const;

type TabKey = (typeof TAB_KEYS)[number];

interface TabSpec {
  key: TabKey;
  label: string;
  icon: React.FC<{ className?: string }>;
}

const TABS: TabSpec[] = [
  { key: 'risk', label: '风险热力图', icon: LayoutGrid },
  { key: 'timing', label: '重点时段', icon: Clock },
  { key: 'patrol', label: '巡检任务', icon: ClipboardList },
  { key: 'drill', label: '演练模式', icon: ShieldAlert },
  { key: 'plans', label: '预案知识库', icon: BookOpen },
  { key: 'samples', label: '复核样本', icon: Database },
  { key: 'reports', label: '安全报告', icon: FileText },
];

const isTabKey = (value: string | null): value is TabKey =>
  value !== null && (TAB_KEYS as readonly string[]).includes(value);

const PreventionPage: React.FC = () => {
  const { state, activeCampus, currentUser } = useAppStore();
  const { events, tasks, drills, plans, activeCampusId } = state;
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const roleTabs =
    currentUser?.role === 'ops'
      ? TABS.filter((tab) => tab.key === 'reports' || tab.key === 'samples')
      : TABS;
  const requestedTab: TabKey = isTabKey(tabParam) ? tabParam : roleTabs[0].key;
  const activeTab: TabKey = roleTabs.some((tab) => tab.key === requestedTab)
    ? requestedTab
    : roleTabs[0].key;

  const handleTabChange = (value: string): void => {
    const next: TabKey = isTabKey(value) ? value : 'risk';
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const overview = useMemo(() => {
    const inScope = (campusId: string): boolean =>
      activeCampusId === 'all' || campusId === activeCampusId;

    const scopedEvents = events.filter((event) => inScope(event.campusId));
    const scopedTasks = tasks.filter((task) => inScope(task.campusId));
    const scopedDrills = drills.filter((drill) => inScope(drill.campusId));
    const scopedPlans = plans.filter((plan) => inScope(plan.campusId));
    const doneTasks = scopedTasks.filter((task) => task.status === 'done').length;

    return {
      monthEvents: scopedEvents.filter(
        (event) => event.status !== 'false_alarm' && isSameMonth(event.createdAt),
      ).length,
      drillCount: scopedDrills.length,
      ongoingDrills: scopedDrills.filter((drill) => drill.status === 'ongoing').length,
      planCount: scopedPlans.length,
      buildingCount: new Set(scopedPlans.map((plan) => plan.buildingName)).size,
      doneTasks,
      totalTasks: scopedTasks.length,
      completionRate: percent(doneTasks, scopedTasks.length),
    };
  }, [events, tasks, drills, plans, activeCampusId]);

  const campusLabel = activeCampus?.shortName ?? '全部校区';

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="预防中心"
        description="从历史告警里找出高风险时段与区域，用巡检、演练和预案把下一次告警压下去。"
      >
        <span className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
          <Building2 className="size-3.5" />
          {campusLabel}
        </span>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <MetricCard
          label="本月事件"
          value={overview.monthEvents}
          unit="条"
          hint={`${campusLabel} · 本月有效告警`}
          icon={<CalendarDays className="size-4" />}
          accent
        />
        <MetricCard
          label="演练次数"
          value={overview.drillCount}
          unit="场"
          hint={`进行中 ${overview.ongoingDrills} 场`}
          icon={<ShieldAlert className="size-4" />}
        />
        <MetricCard
          label="预案数"
          value={overview.planCount}
          unit="条"
          hint={`覆盖 ${overview.buildingCount} 个楼栋`}
          icon={<BookOpen className="size-4" />}
        />
        <MetricCard
          label="巡检完成率"
          value={overview.completionRate}
          unit="%"
          hint={`${overview.doneTasks}/${overview.totalTasks} 项任务已完成`}
          icon={<CheckCircle className="size-4" />}
        />
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange} className="gap-4">
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-lg border border-border bg-card p-1">
          {roleTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <TabsTrigger
                key={tab.key}
                value={tab.key}
                className="flex-none gap-1.5 px-3 py-1.5 text-[12px] data-[state=active]:border-primary/30 data-[state=active]:bg-primary/12 data-[state=active]:text-primary"
              >
                <Icon className="size-3.5" />
                {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <TabsContent value="risk" className="rise">
          <RiskHeatmapTab />
        </TabsContent>
        <TabsContent value="timing" className="rise">
          <TimingTab />
        </TabsContent>
        <TabsContent value="patrol" className="rise">
          <PatrolTab />
        </TabsContent>
        <TabsContent value="drill" className="rise">
          <DrillTab />
        </TabsContent>
        <TabsContent value="plans" className="rise">
          <PlansTab />
        </TabsContent>
        <TabsContent value="samples" className="rise">
          <SamplesTab />
        </TabsContent>
        <TabsContent value="reports" className="rise">
          <ReportsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default PreventionPage;
