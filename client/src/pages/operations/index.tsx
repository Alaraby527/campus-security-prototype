import React, { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';
import { COMPANY_NAME } from '@/store/demo-data';
import { CampusCharts } from './campus-charts';
import { CampusCompareTable } from './campus-compare-table';
import { CampusSummary } from './campus-summary';
import { OverviewCards } from './overview-cards';
import { ReportPanel } from './report-panel';
import {
  buildCampusStats,
  buildOverview,
  buildResponseTrend,
  summarizeAll,
} from './metrics';

const OperationsPage: React.FC = () => {
  const {
    state,
    campuses,
    activeCampus,
    metrics,
    setActiveCampus,
    createReport,
  } = useAppStore();
  const [openReportId, setOpenReportId] = useState<string | null>(null);

  const now = useMemo<Date>(() => new Date(), []);

  const stats = useMemo(
    () => buildCampusStats(campuses, state.events, now),
    [campuses, state.events, now],
  );
  const overall = useMemo(
    () => summarizeAll(state.events, now),
    [state.events, now],
  );
  const overview = useMemo(
    () => buildOverview(campuses, state.events, state.devices, now),
    [campuses, state.events, state.devices, now],
  );
  const trend = useMemo(
    () => buildResponseTrend(state.events, campuses, now),
    [state.events, campuses, now],
  );
  const monthlyReports = useMemo(
    () =>
      state.reports
        .filter((report) => report.type === 'monthly')
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [state.reports],
  );

  const handleGenerateReport = useCallback(() => {
    const reportId = createReport('monthly');
    setOpenReportId(reportId);
    toast.success('已生成本月服务报告', {
      description: '报告已加入月度列表，可展开查看各校区指标与运营建议。',
    });
  }, [createReport]);

  const campusOptions = useMemo(
    () => [
      { id: 'all', label: '全部校区' },
      ...campuses.map((campus) => ({ id: campus.id, label: campus.shortName })),
    ],
    [campuses],
  );

  return (
    <div className="flex flex-col gap-3 xl:h-[calc(100svh-144px)] xl:min-h-[660px] xl:overflow-hidden">
      <PageHeader
        className="shrink-0 pb-3"
        title="多校区运营"
        description={`${COMPANY_NAME} · 多校区统一值守 · 服务范围：${campuses
          .map((campus) => campus.name)
          .join('、')}`}
      >
        <div className="w-full max-w-full overflow-x-auto sm:w-auto">
          <div
            className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/30 p-0.5"
            role="group"
            aria-label="切换当前校区"
          >
          {campusOptions.map((option) => {
            const active = state.activeCampusId === option.id;
            return (
              <Button
                key={option.id}
                size="sm"
                variant={active ? 'default' : 'ghost'}
                aria-pressed={active}
                onClick={() => setActiveCampus(option.id)}
              >
                {option.label}
              </Button>
            );
          })}
          </div>
        </div>
      </PageHeader>

      <div className="shrink-0">
        <OverviewCards stat={overview} />
      </div>

      <div className="grid gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-12">
        <div className="flex min-h-0 flex-col gap-3 xl:col-span-8">
          <CampusCompareTable stats={stats} overall={overall} />
          <div className="flex min-h-0 flex-1 flex-col">
            <CampusCharts stats={stats} trend={trend} />
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-3 xl:col-span-4">
          <CampusSummary campus={activeCampus} metrics={metrics} />
          <ReportPanel
            className="min-h-0 flex-1"
            reports={monthlyReports}
            stats={stats}
            openReportId={openReportId}
            onOpen={setOpenReportId}
            onClose={() => setOpenReportId(null)}
            onGenerate={handleGenerateReport}
          />
        </div>
      </div>
    </div>
  );
};

export default OperationsPage;
