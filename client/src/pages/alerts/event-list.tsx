import React from 'react';
import { ChevronRight, SearchX, Siren } from 'lucide-react';

import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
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
    aria-label={`打开 ${event.buildingName}${event.areaName} 处置卡`}
    className={cn(
      'flex w-full items-start gap-3 border-b border-border/70 px-4 py-3 text-left transition-colors last:border-b-0',
      active ? 'bg-primary/[0.07]' : 'hover:bg-muted/40',
    )}
  >
    <LevelBadge level={event.level} compact className="mt-0.5 shrink-0" />

    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className="truncate text-[13px] font-medium"
          title={`${campusName} · ${event.buildingName} · ${event.areaName}`}
        >
          {campusName} · {event.buildingName} · {event.areaName}
        </span>
        <span className="rounded-sm border border-border px-1.5 text-[10px] text-muted-foreground tnum">
          {event.floor}
        </span>
        <TypeTag type={event.type} />
        {event.status === 'pending' || event.status === 'observing' ? (
          <span className="text-[10px] text-status-pending tnum">
            置信度 {event.confidence.toFixed(2)}
          </span>
        ) : null}
      </div>
      <p className="mt-1 truncate text-[11px] text-muted-foreground" title={event.triggerReason}>
        {event.triggerReason}
      </p>
      {event.falseAlarmReason ? (
        <p
          className="mt-1 truncate text-[11px] text-muted-foreground"
          title={`误报原因：${event.falseAlarmReason}`}
        >
          误报原因：
          <span className="text-foreground/80">{event.falseAlarmReason}</span>
        </p>
      ) : null}
    </div>

    <div className="flex shrink-0 flex-col items-end gap-1">
      <StatusBadge status={event.status} />
      <span className="text-[11px] text-muted-foreground tnum">
        {formatDateTime(event.createdAt)}
      </span>
      <span className="hidden text-[10px] text-muted-foreground/70 tnum sm:block">
        {event.id}
      </span>
    </div>

    <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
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
    title="告警事件"
    subtitle={`按触发时间倒序 · 共 ${totalCount} 条`}
    extra={
      <span className="rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-muted-foreground tnum">
        当前 {events.length} 条
      </span>
    }
    bodyClassName="min-h-[240px]"
  >
    {events.length === 0 ? (
      <EmptyState
        title={filtered ? '没有符合条件的告警' : '当前校区暂无告警'}
        description={
          filtered
            ? '当前筛选条件下没有事件，可放宽等级、类型或状态条件后重试。'
            : '所有事件均已处置完毕，可通过「模拟演示」注入一条告警走通处置流程。'
        }
        icon={filtered ? <SearchX className="size-5" /> : <Siren className="size-5" />}
        action={
          filtered ? (
            <Button variant="outline" size="sm" onClick={onReset}>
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
