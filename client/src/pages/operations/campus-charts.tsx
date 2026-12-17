import React, { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

import { Panel } from '@/components/security/page-header';
import type { CampusStat, ResponseTrend } from './metrics';

const ALERT_COLOR = '#2563EB';
const FALSE_ALARM_COLOR = '#F59E0B';

interface CampusChartsProps {
  stats: CampusStat[];
  trend: ResponseTrend;
}

export const CampusCharts: React.FC<CampusChartsProps> = ({ stats, trend }) => {
  const barOption = useMemo<EChartsOption>(() => {
    const categories = stats.map((stat) => stat.shortName);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11 },
      },
      grid: {
        left: '3%',
        right: '4%',
        top: 24,
        bottom: '18%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        axisTick: { show: false },
        data: categories,
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { type: 'dashed' } },
      },
      series: [
        {
          name: '告警数',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: ALERT_COLOR, borderRadius: [3, 3, 0, 0] },
          data: stats.map((stat) => stat.total),
        },
        {
          name: '误报数',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: FALSE_ALARM_COLOR, borderRadius: [3, 3, 0, 0] },
          data: stats.map((stat) => stat.falseAlarmCount),
        },
      ],
    };
  }, [stats]);

  const lineOption = useMemo<EChartsOption>(
    () => ({
      tooltip: { trigger: 'axis' },
      legend: {
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { fontSize: 11 },
      },
      grid: {
        left: '3%',
        right: '4%',
        top: 24,
        bottom: '18%',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: trend.labels,
        axisTick: { show: false },
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { fontSize: 11 },
        splitLine: { lineStyle: { type: 'dashed' } },
      },
      series: trend.series.map((item) => ({
        name: item.name,
        type: 'line' as const,
        symbol: 'circle',
        symbolSize: 5,
        connectNulls: true,
        itemStyle: { color: item.color },
        lineStyle: { width: 2, color: item.color },
        data: item.data,
      })),
    }),
    [trend],
  );

  return (
    <div className="grid min-h-0 flex-1 gap-3 sm:grid-cols-2">
      <Panel
        className="min-h-0"
        bodyClassName="min-h-0 p-2"
        title="告警数与误报数对比"
        subtitle="各校区累计告警总量与误报数量"
      >
        <ReactECharts
          option={barOption}
          theme="ud"
          notMerge
          style={{ height: '100%', width: '100%', minHeight: 160 }}
        />
      </Panel>
      <Panel
        className="min-h-0"
        bodyClassName="min-h-0 p-2"
        title="响应时长趋势"
        subtitle={trend.caption}
      >
        <ReactECharts
          option={lineOption}
          theme="ud"
          notMerge
          style={{ height: '100%', width: '100%', minHeight: 160 }}
        />
      </Panel>
    </div>
  );
};
