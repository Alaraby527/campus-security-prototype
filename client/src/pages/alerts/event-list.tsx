import React, { useMemo, useState } from 'react';
import {
  BellOff,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Layers,
  SearchX,
  Siren,
} from 'lucide-react';

import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { TYPE_PLAIN } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';
import {
  formatDateTime,
  groupRelatedEvents,
  RELATED_WINDOW_MS,
} from './utils';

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
  nested?: boolean;
  groupCount?: number;
  onSelect: (eventId: string) => void;
}> = ({ event, campusName, active, nested = false, groupCount = 0, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(event.id)}
    aria-label={`打开 ${event.buildingName}${event.areaName} 告警`}
    className={cn(
      'flex w-full flex-col gap-2 border-b border-border/70 px-4 py-3 text-left transition-colors last:border-b-0 sm:flex-row sm:items-start sm:gap-3',
      active
        ? 'bg-primary/[0.07]'
        : nested
          ? 'bg-muted/20 hover:bg-muted/40'
          : 'hover:bg-muted/40',
      nested && 'sm:pl-10',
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
        {groupCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-sm border border-status-l2/40 bg-status-l2/10 px-1.5 py-0.5 text-[11px] font-medium text-status-l2 tnum">
            <Layers className="size-3" />
            同源 {groupCount + 1} 条
          </span>
        ) : null}
        {event.silencedBy ? (
          <span className="inline-flex items-center gap-1 rounded-sm border border-info/40 bg-info/10 px-1.5 py-0.5 text-[11px] font-medium text-info">
            <BellOff className="size-3" />
            静音期间 · 只留档
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">
        {TYPE_PLAIN[event.type]}
      </p>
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

const WINDOW_MINUTES = Math.round(RELATED_WINDOW_MS / 60000);

export const EventList: React.FC<EventListProps> = ({
  events,
  totalCount,
  campusNames,
  filtered,
  focusedId,
  onSelect,
  onReset,
}) => {
  const [mergeRelated, setMergeRelated] = useState<boolean>(true);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  const groups = useMemo(
    () =>
      mergeRelated
        ? groupRelatedEvents(events)
        : events.map((event) => ({
            key: event.id,
            primary: event,
            duplicates: [] as SecurityEvent[],
          })),
    [events, mergeRelated],
  );

  const duplicateCount = groups.reduce(
    (sum, group) => sum + group.duplicates.length,
    0,
  );
  const groupCount = groups.filter((group) => group.duplicates.length > 0).length;

  const toggleGroup = (key: string): void => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <Panel
      title="告警列表"
      subtitle={`按时间排，新的在最上面 · 共 ${totalCount} 条`}
      extra={
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={mergeRelated ? 'secondary' : 'outline'}
            size="sm"
            className="h-8 px-2.5 text-[13px]"
            aria-pressed={mergeRelated}
            onClick={() => setMergeRelated((value) => !value)}
          >
            <Layers className="size-3.5" />
            {mergeRelated ? '已合并同源' : '合并同源'}
          </Button>
          <span className="hidden rounded-sm border border-border bg-muted/40 px-2 py-0.5 text-[13px] text-muted-foreground tnum sm:inline">
            {mergeRelated && duplicateCount > 0
              ? `${groupCount} 组 · ${events.length} 条`
              : `当前 ${events.length} 条`}
          </span>
        </div>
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
          {mergeRelated && duplicateCount > 0 ? (
            <p className="flex items-center gap-1.5 border-b border-border bg-muted/20 px-4 py-2 text-[13px] text-muted-foreground">
              <Layers className="size-3.5 shrink-0 text-status-l2" />
              同位置、同类型、{WINDOW_MINUTES} 分钟内的进行中重复告警已收进主告警，
              共合并 {duplicateCount} 条
            </p>
          ) : null}

          {groups.map((group) => {
            const expanded = expandedKeys.has(group.key);
            return (
              <div key={group.key}>
                <EventRow
                  event={group.primary}
                  campusName={
                    campusNames[group.primary.campusId] ?? group.primary.campusId
                  }
                  active={group.primary.id === focusedId}
                  groupCount={group.duplicates.length}
                  onSelect={onSelect}
                />

                {group.duplicates.length > 0 ? (
                  <>
                    <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/10 px-4 py-1.5 sm:pl-10">
                      <span className="text-[13px] text-muted-foreground">
                        同位置 {WINDOW_MINUTES} 分钟内还有 {group.duplicates.length}{' '}
                        条重复，先看最新这条即可
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 shrink-0 px-2 text-[13px]"
                        aria-expanded={expanded}
                        onClick={() => toggleGroup(group.key)}
                      >
                        {expanded ? (
                          <ChevronUp className="size-3.5" />
                        ) : (
                          <ChevronDown className="size-3.5" />
                        )}
                        {expanded ? '收起' : `展开 ${group.duplicates.length} 条`}
                      </Button>
                    </div>

                    {expanded
                      ? group.duplicates.map((duplicate) => (
                          <EventRow
                            key={duplicate.id}
                            event={duplicate}
                            campusName={
                              campusNames[duplicate.campusId] ?? duplicate.campusId
                            }
                            active={duplicate.id === focusedId}
                            nested
                            onSelect={onSelect}
                          />
                        ))
                      : null}
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
};
