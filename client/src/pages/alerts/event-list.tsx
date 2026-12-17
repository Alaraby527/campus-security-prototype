import React from 'react';
import { ChevronRight, SearchX, Siren } from 'lucide-react';

import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { STATUS_ACCENT, TYPE_PLAIN } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';
import { formatDateTime } from './utils';

interface EventListProps {
  events: SecurityEvent[];
  totalCount: number;
  campusNames: Record<string, string>;
  filtered: boolean;
  focusedId: string | null;
  onSelect: (eventId: string) => void;
  onReset: () => void;
}

const EventRow: React.FC<{
  event: SecurityEvent;
  campusName: string;
  active: boolean;
  onSelect: (eventId: string) => void;
}> = ({ event, campusName, active, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(event.id)}
    aria-label={`打开 ${event.buildingName}${event.areaName} 告警`}
    className={cn(
      'flex w-full flex-col gap-2 border-b border-l-4 border-border/70 px-4 py-3 text-left transition-colors last:border-b-0 sm:flex-row sm:items-start sm:gap-3',
      STATUS_ACCENT[event.status],
      active ? 'bg-primary/[0.07]' : 'hover:bg-muted/40',
    )}
  >
    <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:shrink-0 sm:flex-col sm:items-start sm:justify-start sm:gap-1.5 sm:pt-0.5">
      <LevelBadge level={event.level} />
      <div className="flex items-center gap-2 sm:hidden">
        <StatusBadge status={event.status} />
        <span className="text-[12px] text-muted-foreground tnum">
          {formatDateTime(event.createdAt)}
        </span>
      </div>
    </div>

    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className="text-[16px] font-medium leading-snug"
          title={`${campusName} · ${event.buildingName} · ${event.areaName}`}
        >
          {event.buildingName} · {event.areaName}
        </span>
        <TypeTag type={event.type} />
      </div>
      <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{TYPE_PLAIN[event.type]}</p>
      {event.falseAlarmReason ? (
        <p className="mt-1 text-[13px] text-muted-foreground">
          误报原因：<span className="text-foreground/80">{event.falseAlarmReason}</span>
        </p>
      ) : null}
    </div>

    <div className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
      <StatusBadge status={event.status} />
      <span className="text-[13px] text-muted-foreground tnum">
        {formatDateTime(event.createdAt)}
      </span>
    </div>

    <ChevronRight className="mt-1 hidden size-5 shrink-0 text-muted-foreground sm:block" />
  </button>
);

export const EventList: React.FC<EventListProps> = ({
  events,
  totalCount,
  campusNames,
  filtered,
  focusedId,
  onSelect,
  onReset,
}) => (
  <Panel
    title="告警列表"
    subtitle={`按时间排，新的在最上面 · 共 ${totalCount} 条`}
    extra={
      <span className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-[13px] text-muted-foreground tnum">
        当前 {events.length} 条
      </span>
    }
    bodyClassName="min-h-[240px]"
  >
    {events.length === 0 ? (
      <EmptyState
        title={filtered ? '没有找到符合条件的告警' : '当前校区暂无告警'}
        description={
          filtered
            ? '换个条件再试试，或者点下面把筛选清掉。'
            : '所有告警都已经处理完了。'
        }
        icon={filtered ? <SearchX className="size-5" /> : <Siren className="size-5" />}
        action={
          filtered ? (
            <Button variant="outline" size="sm" className="h-10 text-[15px]" onClick={onReset}>
              清除筛选条件
            </Button>
          ) : null
        }
      />
    ) : (
      <div>
        {events.map((event) => (
          <EventRow
            key={event.id}
            event={event}
            campusName={campusNames[event.campusId] ?? event.campusId}
            active={event.id === focusedId}
            onSelect={onSelect}
          />
        ))}
      </div>
    )}
  </Panel>
);