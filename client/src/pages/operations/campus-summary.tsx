import React from 'react';
import { Building2 } from 'lucide-react';

import { Panel } from '@/components/security/page-header';
import type { Campus, DashboardMetrics } from '@/store/types';

interface CampusSummaryProps {
  campus: Campus | null;
  metrics: DashboardMetrics;
}

interface SummaryItem {
  label: string;
  value: string;
  unit: string;
}

export const CampusSummary: React.FC<CampusSummaryProps> = ({
  campus,
  metrics,
}) => {
  const items: SummaryItem[] = [
    { label: '今日告警', value: String(metrics.todayCount), unit: '条' },
    { label: '待处置', value: String(metrics.pendingCount), unit: '条' },
    { label: '今日闭环', value: String(metrics.closedCount), unit: '条' },
    {
      label: '平均首次干预',
      value:
        metrics.avgFirstActionMinutes === null
          ? '—'
          : String(Math.round(metrics.avgFirstActionMinutes * 60)),
      unit: metrics.avgFirstActionMinutes === null ? '' : '秒',
    },
    { label: 'L3 今日', value: String(metrics.l3Today), unit: '条' },
    {
      label: '设备在线',
      value: `${metrics.onlineDeviceCount}/${metrics.totalDeviceCount}`,
      unit: '台',
    },
  ];

  return (
    <Panel
      title="当前校区"
      subtitle={`${campus?.shortName ?? '全部校区'} · ${
        campus ? '切换后全站按该校区过滤' : '汇总两校区数据'
      }`}
      extra={
        <span className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
          <Building2 className="size-3" />
          实时
        </span>
      }
    >
      <div className="grid grid-cols-3 gap-2 p-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="rounded-md border border-border bg-muted/20 px-2.5 py-2"
          >
            <div className="truncate text-[10px] text-muted-foreground">
              {item.label}
            </div>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="font-display text-[16px] font-semibold leading-none tnum">
                {item.value}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {item.unit}
              </span>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
};
