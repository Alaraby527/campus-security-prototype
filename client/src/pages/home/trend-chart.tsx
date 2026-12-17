import React, { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

import { Panel } from '@/components/security/page-header';
import type { SecurityEvent } from '@/store/types';

import { dayLabelOf } from './helpers';

const DAY_MS = 86400000;
const LINE_COLOR = '#2563EB';

interface TrendChartPanelProps {
  events: SecurityEvent[];
}

export const TrendChartPanel: React.FC<TrendChartPanelProps> = ({ events }) => {
  const trend = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const todayStart = start.getTime();
    const starts: number[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      starts.push(todayStart - offset * DAY_MS);
    }
    const counts = starts.map(
      (dayStart) =>
        events.filter((event) => {
          if (event.status === 'false_alarm') return false;
          const time = new Date(event.createdAt).getTime();
          return time >= dayStart && time < dayStart + DAY_MS;
        }).length,
    );
    return {
      labels: starts.map((time) => dayLabelOf(time)),
      counts,
      total: counts.reduce((sum, value) => sum + value, 0),
    };
  }, [events]);

  const option: EChartsOption = {
    tooltip: { trigger: 'axis' },
    grid: { left: 8, right: 16, top: 20, bottom: 12, containLabel: true },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trend.labels,
      axisTick: { show: false },
    },
    yAxis: { type: 'value', minInterval: 1 },
    series: [
      {
        name: '有效告警',
        type: 'line',
        data: trend.counts,
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        itemStyle: { color: LINE_COLOR },
        lineStyle: { width: 2, color: LINE_COLOR },
        areaStyle: { color: LINE_COLOR, opacity: 0.18 },
      },
    ],
  };

  return (
    <Panel
      title="近 7 日告警趋势"
      subtitle="按事件触发时间统计，已排除误报"
      extra={
        <span className="text-[11px] text-muted-foreground">
          累计 <span className="tnum text-foreground">{trend.total}</span> 条
        </span>
      }
      bodyClassName="p-2"
    >
      <ReactECharts
        option={option}
        theme="ud"
        className="h-[300px] w-full"
        notMerge
        lazyUpdate
      />
    </Panel>
  );
};
