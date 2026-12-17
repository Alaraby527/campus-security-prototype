import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

import { PageHeader } from '@/components/security/page-header';
import { SimulationDialog } from '@/components/simulation-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { SecurityEvent } from '@/store/types';
import { DisposalSheet } from './disposal-sheet';
import { EventList } from './event-list';
import { FilterBar } from './filter-bar';
import type { EventFilters } from './utils';
import { DEFAULT_FILTERS, filterEvents, hasActiveFilters } from './utils';

const StatBlock: React.FC<{
  label: string;
  hint: string;
  value: number;
  tone: string;
}> = ({ label, hint, value, tone }) => (
  <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
    <div className="min-w-0">
      <p className="truncate text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate text-[10px] text-muted-foreground/70">{hint}</p>
    </div>
    <span className={cn('font-mono text-[24px] leading-none tnum', tone)}>
      {value}
    </span>
  </div>
);

const AlertsPage: React.FC = () => {
  const { visibleEvents, campuses, state, metrics, setActiveCampus, eventById } =
    useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, setFilters] = useState<EventFilters>(DEFAULT_FILTERS);
  const [simulationOpen, setSimulationOpen] = useState<boolean>(false);

  const focusId = searchParams.get('focus');
  const focusEvent: SecurityEvent | undefined = focusId
    ? eventById(focusId)
    : undefined;

  const filteredEvents = useMemo(
    () => filterEvents(visibleEvents, filters),
    [visibleEvents, filters],
  );

  const campusNames = useMemo(
    () =>
      campuses.reduce<Record<string, string>>((acc, campus) => {
        acc[campus.id] = campus.shortName;
        return acc;
      }, {}),
    [campuses],
  );

  const stats = useMemo(() => {
    const countBy = (status: SecurityEvent['status']): number =>
      visibleEvents.filter((event) => event.status === status).length;
    return {
      pending: countBy('pending'),
      observing: countBy('observing'),
      dispatched: countBy('dispatched'),
      closedToday: metrics.closedCount,
    };
  }, [visibleEvents, metrics.closedCount]);

  const openEvent = (eventId: string): void => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('focus', eventId);
      return next;
    });
  };

  const closeEvent = (): void => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('focus');
        return next;
      },
      { replace: true },
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="告警中心"
        description="按等级、类型、状态与校区筛选事件，打开一屏处置卡完成确认、广播、派单与消警。"
      >
        <Button
          variant="outline"
          size="sm"
          className="border-status-l2/40 text-status-l2 hover:bg-status-l2/10"
          onClick={() => setSimulationOpen(true)}
        >
          <Sparkles />
          模拟演示
        </Button>
      </PageHeader>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBlock
            label="待确认"
            hint={`超 ${state.thresholds.escalateSeconds} 秒自动升级`}
            value={stats.pending}
            tone="text-status-pending"
          />
          <StatBlock
            label="观察中"
            hint="低置信仅记录"
            value={stats.observing}
            tone="text-info"
          />
          <StatBlock
            label="处置中"
            hint="现场核查与派单"
            value={stats.dispatched}
            tone="text-destructive"
          />
          <StatBlock
            label="今日闭环"
            hint="已消警 / 已闭环"
            value={stats.closedToday}
            tone="text-status-closed"
          />
        </div>

        <FilterBar
          filters={filters}
          onFiltersChange={setFilters}
          campusId={state.activeCampusId}
          campuses={campuses}
          onCampusChange={setActiveCampus}
          resultCount={filteredEvents.length}
          totalCount={visibleEvents.length}
        />

        <EventList
          events={filteredEvents}
          totalCount={visibleEvents.length}
          campusNames={campusNames}
          filtered={hasActiveFilters(filters)}
          focusedId={focusId}
          onSelect={openEvent}
          onReset={() => setFilters(DEFAULT_FILTERS)}
        />
      </div>

      <SimulationDialog open={simulationOpen} onOpenChange={setSimulationOpen} />

      {focusEvent ? (
        <DisposalSheet key={focusEvent.id} event={focusEvent} onClose={closeEvent} />
      ) : null}
    </div>
  );
};

export default AlertsPage;
