import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Flame } from 'lucide-react';

import { LevelBadge } from '@/components/security/badges';
import { Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { LEVEL_LABELS, TYPE_LABELS } from '@/store/labels';
import type { AlarmLevel, SecurityEvent } from '@/store/types';

const StatusCell: React.FC<{
  label: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, hint, children }) => (
  <div className="px-4 py-3">
    <p className="text-[11px] text-muted-foreground">{label}</p>
    <div className="mt-1 flex items-baseline gap-1.5">{children}</div>
    {hint ? (
      <p className="mt-1 text-[10px] text-muted-foreground">{hint}</p>
    ) : null}
  </div>
);

interface MonitorStatusStripProps {
  clock: string;
  dateLabel: string;
  onlineCameras: number;
  totalCameras: number;
  activeCount: number;
  pendingCount: number;
  dispatchedCount: number;
  topLevel?: AlarmLevel;
  l3Event?: SecurityEvent;
}

export const MonitorStatusStrip: React.FC<MonitorStatusStripProps> = ({
  clock,
  dateLabel,
  onlineCameras,
  totalCameras,
  activeCount,
  pendingCount,
  dispatchedCount,
  topLevel,
  l3Event,
}) => (
  <div className="space-y-3">
    <Panel className="relative">
      <div
        className="tech-grid pointer-events-none absolute inset-0 opacity-70"
        aria-hidden
      />
      <div className="relative grid grid-cols-2 divide-x divide-y divide-border/60 sm:grid-cols-4 sm:divide-y-0">
        <StatusCell label="当前时间" hint={dateLabel}>
          <span className="tnum text-[24px] font-semibold leading-none">
            {clock}
          </span>
        </StatusCell>
        <StatusCell
          label="在线摄像头"
          hint={totalCameras === onlineCameras ? '全部在线' : `离线 ${totalCameras - onlineCameras} 路`}
        >
          <span className="tnum text-[24px] font-semibold leading-none text-status-online">
            {onlineCameras}
          </span>
          <span className="tnum text-[13px] text-muted-foreground">
            / {totalCameras}
          </span>
        </StatusCell>
        <StatusCell
          label="当前活动告警"
          hint={`待确认 ${pendingCount} · 处置中 ${dispatchedCount}`}
        >
          <span
            className={
              activeCount > 0
                ? 'tnum text-[24px] font-semibold leading-none text-status-l2'
                : 'tnum text-[24px] font-semibold leading-none'
            }
          >
            {activeCount}
          </span>
          <span className="text-[11px] text-muted-foreground">条</span>
        </StatusCell>
        <StatusCell
          label="最高等级"
          hint={topLevel ? LEVEL_LABELS[topLevel] : '当前无活动告警'}
        >
          {topLevel ? (
            <LevelBadge level={topLevel} />
          ) : (
            <span className="tnum text-[18px] leading-none text-muted-foreground">
              —
            </span>
          )}
        </StatusCell>
      </div>
    </Panel>

    {l3Event ? (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-status-l3/45 bg-status-l3/12 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Flame className="size-4 shrink-0 text-status-l3" />
          <p className="min-w-0 text-[13px] leading-snug">
            <span className="tnum font-semibold text-status-l3">
              L3 {TYPE_LABELS[l3Event.type]}
            </span>
            <span className="mx-1.5 text-muted-foreground">·</span>
            <span className="break-words">
              {l3Event.buildingName} {l3Event.floor} {l3Event.areaName}
            </span>
            <span className="mx-1.5 text-muted-foreground">·</span>
            <span className="text-status-l3/90">已自动触发声光与广播</span>
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={`/alerts?focus=${l3Event.id}`}>
            进入详情
            <ArrowUpRight />
          </Link>
        </Button>
      </div>
    ) : null}
  </div>
);
