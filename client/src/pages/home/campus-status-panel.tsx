import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';

import { LevelBadge } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type {
  AlarmLevel,
  Campus,
  SecurityDevice,
  SecurityEvent,
} from '@/store/types';

import { isActiveEvent } from './helpers';

interface CampusStatusPanelProps {
  campuses: Campus[];
  events: SecurityEvent[];
  devices: SecurityDevice[];
}

interface BuildingRisk {
  id: string;
  name: string;
  count: number;
  level: AlarmLevel;
}

interface CampusSummary {
  id: string;
  name: string;
  address: string;
  pending: number;
  online: number;
  total: number;
  topLevel: AlarmLevel | null;
  risks: BuildingRisk[];
}

const LEVEL_RANK: Record<AlarmLevel, number> = { L1: 1, L2: 2, L3: 3 };

const RISK_BAR: Record<AlarmLevel, string> = {
  L1: 'bg-status-l1',
  L2: 'bg-status-l2',
  L3: 'bg-status-l3',
};

const highestLevel = (levels: AlarmLevel[]): AlarmLevel | null =>
  levels.length > 0
    ? levels.reduce((top, level) =>
        LEVEL_RANK[level] > LEVEL_RANK[top] ? level : top,
      )
    : null;

export const CampusStatusPanel: React.FC<CampusStatusPanelProps> = ({
  campuses,
  events,
  devices,
}) => {
  const navigate = useNavigate();
  const { setActiveCampus } = useAppStore();
  const summaries = useMemo<CampusSummary[]>(
    () =>
      campuses.map((campus) => {
        const campusEvents = events.filter((event) => event.campusId === campus.id);
        const activeEvents = campusEvents.filter((event) =>
          isActiveEvent(event.status),
        );
        const campusDevices = devices.filter(
          (device) => device.campusId === campus.id,
        );

        const grouped = new Map<string, BuildingRisk>();
        activeEvents.forEach((event) => {
          const current = grouped.get(event.buildingId);
          if (!current) {
            grouped.set(event.buildingId, {
              id: event.buildingId,
              name: event.buildingName,
              count: 1,
              level: event.level,
            });
            return;
          }
          grouped.set(event.buildingId, {
            ...current,
            count: current.count + 1,
            level:
              LEVEL_RANK[event.level] > LEVEL_RANK[current.level]
                ? event.level
                : current.level,
          });
        });

        const risks = Array.from(grouped.values())
          .sort((a, b) => b.count - a.count || LEVEL_RANK[b.level] - LEVEL_RANK[a.level])
          .slice(0, 3);

        return {
          id: campus.id,
          name: campus.shortName,
          address: campus.address,
          pending: activeEvents.length,
          online: campusDevices.filter((device) => device.status === 'online')
            .length,
          total: campusDevices.length,
          topLevel: highestLevel(activeEvents.map((event) => event.level)),
          risks,
        };
      }),
    [campuses, events, devices],
  );

  const hasData = summaries.some((summary) => summary.total > 0 || summary.pending > 0);

  return (
    <Panel
      title="各校区 / 区域状态"
      subtitle="待处置数量、设备在线与楼栋风险最高的点位"
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          {summaries.length} 个校区
        </span>
      }
    >
      {hasData ? (
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          {summaries.map((summary) => (
            <button
              key={summary.id}
              type="button"
              title={`切换到${summary.name}并查看实时监控`}
              onClick={() => {
                setActiveCampus(summary.id);
                navigate('/monitor');
              }}
              className="w-full rounded-md border border-border bg-background/30 p-3 text-left transition-colors hover:border-border/80 hover:bg-accent/30"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium">{summary.name}</p>
                  <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                    {summary.address}
                  </p>
                </div>
                {summary.topLevel ? (
                  <LevelBadge level={summary.topLevel} compact />
                ) : (
                  <span className="rounded-sm border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    无活跃告警
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/60 pt-2.5 text-[10px] text-muted-foreground">
                <div>
                  <p className="tracking-wide">待处置</p>
                  <p
                    className={cn(
                      'mt-0.5 font-display text-[18px] leading-none tnum',
                      summary.pending > 0
                        ? 'text-status-pending'
                        : 'text-foreground',
                    )}
                  >
                    {summary.pending}
                  </p>
                </div>
                <div>
                  <p className="tracking-wide">在线设备</p>
                  <p className="mt-0.5 font-display text-[18px] leading-none text-foreground tnum">
                    {summary.online}
                    <span className="ml-0.5 text-[10px] text-muted-foreground">
                      / {summary.total}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="tracking-wide">风险楼栋</p>
                  <p className="mt-0.5 font-display text-[18px] leading-none text-foreground tnum">
                    {summary.risks.length}
                  </p>
                </div>
              </div>

              <ul className="mt-2.5 space-y-1.5">
                {summary.risks.length > 0 ? (
                  summary.risks.map((risk) => (
                    <li key={risk.id} className="flex items-center gap-2 text-[11px]">
                      <span
                        className={cn('h-3.5 w-[3px] rounded-full', RISK_BAR[risk.level])}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1 truncate text-foreground/90">
                        {risk.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-muted-foreground tnum">
                        {risk.count} 条
                      </span>
                      <LevelBadge level={risk.level} compact />
                    </li>
                  ))
                ) : (
                  <li className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <span className="h-1.5 w-1.5 rounded-full bg-status-online" />
                    当前无进行中风险
                  </li>
                )}
              </ul>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState
          title="暂无校区数据"
          description="尚未接入校区与设备，请前往设备管理完成点位绑定。"
          icon={<Building2 className="size-4" />}
        />
      )}
    </Panel>
  );
};
