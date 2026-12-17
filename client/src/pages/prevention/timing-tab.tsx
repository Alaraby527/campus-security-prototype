import React, { useMemo, useState } from 'react';
import { Clock, Inbox, MapPin } from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { LEVEL_STYLES } from '@/store/labels';
import { useAppStore } from '@/store/app-store';
import type { AlarmLevel } from '@/store/types';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

import {
  buildRiskModel,
  bucketIndexOfHour,
  formatDateTime,
  RISK_LABELS,
  TIME_BUCKETS,
} from './risk';

interface SlotSpec {
  id: string;
  title: string;
  time: string;
  note: string;
  bucket: number;
}

const TIER_BAR: Record<AlarmLevel, string> = {
  L1: 'bg-status-l1',
  L2: 'bg-status-l2',
  L3: 'bg-status-l3',
};

const TimingTab: React.FC = () => {
  const { state, campuses } = useAppStore();
  const { events, drills, plans, activeCampusId } = state;
  const [assemblyBucket, setAssemblyBucket] = useState<number>(
    bucketIndexOfHour(15),
  );

  const scopedEvents = useMemo(
    () =>
      activeCampusId === 'all'
        ? events
        : events.filter((event) => event.campusId === activeCampusId),
    [events, activeCampusId],
  );

  const model = useMemo(
    () =>
      buildRiskModel({
        events: scopedEvents,
        campuses,
        campusId: activeCampusId,
        drills,
        plans,
      }),
    [scopedEvents, campuses, activeCampusId, drills, plans],
  );

  const slots: SlotSpec[] = useMemo(
    () => [
      {
        id: 'break',
        title: '课间操',
        time: '09:30',
        note: '楼梯口与走廊短时人流叠加',
        bucket: bucketIndexOfHour(9),
      },
      {
        id: 'lunch',
        title: '午饭',
        time: '12:00',
        note: '食堂出入口与后厨通道密集',
        bucket: bucketIndexOfHour(12),
      },
      {
        id: 'leave',
        title: '放学',
        time: '17:20',
        note: '校门与主干道人车混行',
        bucket: bucketIndexOfHour(17),
      },
      {
        id: 'assembly',
        title: '集会',
        time: TIME_BUCKETS[assemblyBucket].range,
        note: '操场进出通道与看台疏散口',
        bucket: assemblyBucket,
      },
    ],
    [assemblyBucket],
  );

  const focusAreas = model.buildingSummaries.filter((item) => item.count > 0);

  return (
    <div className="space-y-4">
      <Panel
        title="重点时段提醒"
        subtitle="按当前校区历史告警与演练加权推导，用于排班与定点值守，不含误报"
        extra={
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">集会时段</span>
            <Select
              value={String(assemblyBucket)}
              onValueChange={(value: string) =>
                setAssemblyBucket(Number(value))
              }
            >
              <SelectTrigger className="h-8 w-[132px] text-xs">
                <SelectValue placeholder="选择时段" />
              </SelectTrigger>
              <SelectContent>
                {TIME_BUCKETS.map((bucket, index) => (
                  <SelectItem key={bucket.key} value={String(index)}>
                    {bucket.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
        bodyClassName="p-4"
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {slots.map((slot) => {
            const summary = model.buckets[slot.bucket];
            return (
              <div
                key={slot.id}
                className="rounded-lg border border-border bg-background/40 p-4 transition-colors duration-200 hover:border-border/80 hover:bg-accent/30"
                data-ai-section-type="card-stat"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium">{slot.title}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground tnum">
                      <Clock className="size-3" />
                      {slot.time}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                      LEVEL_STYLES[summary.tier],
                    )}
                  >
                    {RISK_LABELS[summary.tier]}
                  </span>
                </div>
                <div className="mt-3 flex items-baseline gap-1.5">
                  <span className="font-display text-[28px] font-semibold leading-none tnum">
                    {summary.count}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    条历史告警
                  </span>
                  <span className="ml-auto text-[11px] text-muted-foreground tnum">
                    分值 {summary.score}
                  </span>
                </div>
                <p className="mt-2 truncate text-[11px] text-muted-foreground">
                  {summary.topBuilding
                    ? `重点楼栋：${summary.topBuilding}`
                    : '该时段暂无集中告警楼栋'}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground/80">
                  {slot.note}
                </p>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel
        title="重点区域"
        subtitle="按历史告警数排序，色条为区域风险等级"
        extra={
          <span className="text-[11px] text-muted-foreground tnum">
            {focusAreas.length} 个区域
          </span>
        }
        bodyClassName="p-0"
      >
        {focusAreas.length === 0 ? (
          <EmptyState
            title="暂无高风险区域"
            description="当前范围内还没有告警记录。可先到实时监控注入模拟告警，再回到这里查看区域排序。"
            icon={<Inbox className="size-4" />}
          />
        ) : (
          <ul className="divide-y divide-border">
            {focusAreas.map((area, index) => (
              <li
                key={area.name}
                className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/30"
              >
                <span className="w-5 shrink-0 text-[11px] text-muted-foreground tnum">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span
                  className={cn('h-8 w-[3px] shrink-0 rounded-sm', TIER_BAR[area.tier])}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-[13px] font-medium">
                    <MapPin className="size-3.5 text-muted-foreground" />
                    <span className="truncate">{area.name}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {area.latestAt
                      ? `最近事件 ${formatDateTime(area.latestAt)} · ${area.latestArea}`
                      : '暂无最近事件'}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground tnum">
                  <span>{area.count} 条</span>
                  <span>分值 {area.score}</span>
                </div>
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                    LEVEL_STYLES[area.tier],
                  )}
                >
                  {RISK_LABELS[area.tier]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
};

export default TimingTab;
