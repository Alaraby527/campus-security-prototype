import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BellOff, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { PageHeader } from '@/components/security/page-header';
import { SimulationDialog } from '@/components/simulation-dialog';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import {
  activeSilences,
  describeSilenceScope,
} from '@/store/alert-noise';
import { useAppStore } from '@/store/app-store';
import { TYPE_LABELS } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';
import { DisposalSheet } from './disposal-sheet';
import { EventList } from './event-list';
import { FilterBar } from './filter-bar';
import { SilenceDialog } from './silence-dialog';
import type { EventFilters } from './utils';
import { DEFAULT_FILTERS, filterEvents, hasActiveFilters } from './utils';

const StatBlock: React.FC<{
  label: string;
  hint: string;
  value: number;
  tone: string;
  active?: boolean;
  onClick?: () => void;
}> = ({ label, hint, value, tone, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={!onClick}
    aria-pressed={active}
    className={cn(
      'flex flex-col items-start gap-1 rounded-lg border bg-card px-3 py-2.5 text-left transition-colors enabled:hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between sm:gap-3',
      active ? 'border-primary/50' : 'border-border',
    )}
  >
    <div className="min-w-0">
      <p className="text-[14px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-[12px] text-muted-foreground/70">{hint}</p>
    </div>
    <span className={cn('font-mono text-[22px] leading-none tnum sm:text-[24px]', tone)}>
      {value}
    </span>
  </button>
);

const pad2 = (value: number): string => String(value).padStart(2, '0');

const untilLabel = (iso: string): string => {
  const date = new Date(iso);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

const AlertsPage: React.FC = () => {
  const {
    visibleEvents,
    campuses,
    state,
    metrics,
    currentUser,
    setActiveCampus,
    eventById,
    endSilence,
  } = useAppStore();
  const now = useNow(30000);
  const [searchParams, setSearchParams] = useSearchParams();
  const filters: EventFilters = {
    level: (searchParams.get('level') as EventFilters['level']) ?? DEFAULT_FILTERS.level,
    type: (searchParams.get('type') as EventFilters['type']) ?? DEFAULT_FILTERS.type,
    status: (searchParams.get('status') as EventFilters['status']) ?? DEFAULT_FILTERS.status,
    keyword: searchParams.get('q') ?? DEFAULT_FILTERS.keyword,
    todayClosed: searchParams.get('closed_today') === '1',
  };
  const setFilters = (next: EventFilters): void => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        const entries: [string, string, string][] = [
          ['level', next.level, 'all'],
          ['type', next.type, 'all'],
          ['status', next.status, 'all'],
          ['q', next.keyword, ''],
        ];
        entries.forEach(([key, value, empty]) => {
          if (value === empty) params.delete(key);
          else params.set(key, value);
        });
        if (next.todayClosed) params.set('closed_today', '1');
        else params.delete('closed_today');
        return params;
      },
      { replace: true },
    );
  };
  const toggleStatus = (status: EventFilters['status']): void =>
    setFilters({
      ...filters,
      todayClosed: false,
      status: filters.status === status ? 'all' : status,
    });
  const toggleTodayClosed = (): void =>
    setFilters({
      ...filters,
      status: 'all',
      todayClosed: !filters.todayClosed,
    });
  const [simulationOpen, setSimulationOpen] = useState<boolean>(false);
  const [silenceOpen, setSilenceOpen] = useState<boolean>(false);
  const [silencesExpanded, setSilencesExpanded] = useState<boolean>(false);

  const scopedSilences = useMemo(
    () =>
      activeSilences(state.silences, now).filter(
        (silence) =>
          state.activeCampusId === 'all' ||
          silence.campusId === state.activeCampusId,
      ),
    [state.silences, state.activeCampusId, now],
  );

  const campusShortName = (campusId: string): string =>
    campuses.find((campus) => campus.id === campusId)?.shortName ?? campusId;

  const handleEndSilence = (silenceId: string): void => {
    endSilence(silenceId);
    toast.success('已解除临时静音', {
      description: '这个范围的新告警会恢复正常弹窗与自动广播',
    });
  };

  const focusId = searchParams.get('focus');
  const focusEvent: SecurityEvent | undefined = focusId
    ? eventById(focusId)
    : undefined;

  const filteredEvents = useMemo(
    () => filterEvents(visibleEvents, filters),
    [
      visibleEvents,
      filters.level,
      filters.type,
      filters.status,
      filters.keyword,
      filters.todayClosed,
    ],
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
      active: visibleEvents.filter((event) =>
        ['pending', 'observing', 'dispatched'].includes(event.status),
      ).length,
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
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="告警中心"
        description="有告警先看「待处置」，点开照着上面的步骤做就行。"
      >
        <Button
          variant="outline"
          size="sm"
          className="border-info/40 text-info hover:bg-info/10"
          onClick={() => setSilenceOpen(true)}
        >
          <BellOff />
          临时静音
        </Button>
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
        {scopedSilences.length > 0 ? (
          <div className="overflow-hidden rounded-lg border border-info/35 bg-info/[0.06]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-3 py-2.5">
              <BellOff className="size-4 shrink-0 text-info" />
              <p className="text-[14px] font-medium text-info">
                正在临时静音 {scopedSilences.length} 项
              </p>
              <p className="text-[13px] text-muted-foreground">
                静音范围内新告警只留档，不弹窗、不自动广播
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="ml-auto h-9 px-2 text-[14px]"
                aria-expanded={silencesExpanded}
                onClick={() => setSilencesExpanded((value) => !value)}
              >
                {silencesExpanded ? '收起' : '查看 / 解除'}
              </Button>
            </div>
            {silencesExpanded ? (
              <ul className="divide-y divide-border/60 border-t border-info/20">
                {scopedSilences.map((silence) => (
                  <li
                    key={silence.id}
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px]">
                        {campusShortName(silence.campusId)} ·{' '}
                        {describeSilenceScope(
                          silence,
                          (type) => TYPE_LABELS[type],
                        )}
                      </p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">
                        原因：{silence.reason} · {silence.createdBy} 设置 · 到{' '}
                        <span className="tnum">{untilLabel(silence.expiresAt)}</span>{' '}
                        自动恢复
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 text-[13px]"
                      onClick={() => handleEndSilence(silence.id)}
                    >
                      提前解除
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatBlock
            label="待处置"
            hint="没处理完的都在下面"
            value={stats.active}
            tone="text-status-pending"
            active={filters.status === 'active'}
            onClick={() => toggleStatus('active')}
          />
          <StatBlock
            label="待处理"
            hint="还没确认的，点开看看"
            value={stats.pending}
            tone="text-status-l2"
            active={filters.status === 'pending'}
            onClick={() => toggleStatus('pending')}
          />
          <StatBlock
            label="处理中"
            hint="已经派人了，等着现场回话"
            value={stats.dispatched}
            tone="text-destructive"
            active={filters.status === 'dispatched'}
            onClick={() => toggleStatus('dispatched')}
          />
          <StatBlock
            label="今天处理完的"
            hint="点一下看是哪些"
            value={stats.closedToday}
            tone="text-status-closed"
            active={filters.todayClosed}
            onClick={toggleTodayClosed}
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
      <SilenceDialog
        open={silenceOpen}
        onOpenChange={setSilenceOpen}
        defaultCampusId={
          state.activeCampusId === 'all'
            ? currentUser?.campusId ?? campuses[0]?.id ?? ''
            : state.activeCampusId
        }
      />

      {focusEvent ? (
        <DisposalSheet key={focusEvent.id} event={focusEvent} onClose={closeEvent} />
      ) : null}
    </div>
  );
};

export default AlertsPage;
