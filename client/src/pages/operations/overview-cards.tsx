import React from 'react';
import { Building2, CheckCircle2, Timer, Video } from 'lucide-react';

import { MetricCard } from '@/components/security/metric-card';
import type { OverviewStat } from './metrics';

interface OverviewCardsProps {
  stat: OverviewStat;
}

const formatTrend = (value: number | null, unit: string): string | undefined =>
  value === null ? undefined : `${Math.abs(value).toFixed(0)}${unit}`;

export const OverviewCards: React.FC<OverviewCardsProps> = ({ stat }) => {
  const onlineRate =
    stat.deviceCount === 0
      ? 0
      : Math.round((stat.onlineDeviceCount / stat.deviceCount) * 100);
  const closeTrend =
    stat.closeRateDelta === null
      ? 'flat'
      : stat.closeRateDelta > 0
        ? 'up'
        : stat.closeRateDelta < 0
          ? 'down'
          : 'flat';

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
      <MetricCard
        label="服务校区数"
        value={stat.campusCount}
        unit="个"
        hint={`本月告警 ${stat.monthCount} 条`}
        icon={<Building2 className="size-4" />}
        accent
      />
      <MetricCard
        label="管理设备数"
        value={stat.deviceCount}
        unit="台"
        hint={`在线 ${stat.onlineDeviceCount} 台`}
        trend="flat"
        trendLabel={`${onlineRate}% 在线`}
        icon={<Video className="size-4" />}
      />
      <MetricCard
        label="平均首次干预"
        value={stat.avgFirstActionSeconds === null ? '—' : stat.avgFirstActionSeconds}
        unit="秒"
        hint={`基于 ${stat.responseSamples} 条有效处置节点`}
        trend={stat.responseTrend}
        trendGood={stat.responseTrend === 'down'}
        trendLabel={formatTrend(stat.responseDeltaSeconds, ' 秒')}
        icon={<Timer className="size-4" />}
      />
      <MetricCard
        label="闭环率"
        value={stat.closeRate === null ? '—' : stat.closeRate.toFixed(1)}
        unit="%"
        hint={`已结束事件 ${stat.finishedCount} 条`}
        trend={closeTrend}
        trendGood={closeTrend === 'up'}
        trendLabel={
          stat.closeRateDelta === null
            ? undefined
            : `${Math.abs(stat.closeRateDelta).toFixed(1)} pt`
        }
        icon={<CheckCircle2 className="size-4" />}
      />
    </div>
  );
};
