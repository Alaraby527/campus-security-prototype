import React, { useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import type {
  CallbackDataParams,
  TopLevelFormatterParams,
} from 'echarts/types/dist/shared';
import { ClipboardList, Inbox } from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';

import InspectionDialog from './inspection-dialog';

import { buildRiskModel, TIME_BUCKETS } from './risk';

const RISK_COLORS: string[] = ['#E8F1FE', '#7DD3FC', '#34D399', '#F59E0B', '#EF4444'];

const RiskHeatmapTab: React.FC = () => {
  const { state, campuses } = useAppStore();
  const { events, drills, plans, activeCampusId } = state;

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

  const [inspectAt, setInspectAt] = useState<string | null>(null);
  const topBuildings = useMemo(() => {
    const totals = new Map<string, number>();
    model.cells.forEach((cell) => {
      totals.set(cell.building, (totals.get(cell.building) ?? 0) + cell.score);
    });
    return [...totals.entries()]
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
  }, [model]);

  const option = useMemo<EChartsOption>(() => {
    const cells = model.cells;
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'item',
        formatter: (params: TopLevelFormatterParams) => {
          const list = Array.isArray(params) ? params : [params];
          const cell = cells[list[0]?.dataIndex ?? 0];
          if (!cell) return '';
          const bucket = TIME_BUCKETS[cell.bucket];
          const drillNote =
            cell.drillBonus > 0 ? ` + 演练加权 ${cell.drillBonus}` : '';
          return [
            `<div style="font-weight:600;margin-bottom:2px">${cell.building} · ${bucket.label} 时段</div>`,
            `<div style="opacity:.7">${bucket.range}</div>`,
            `<div style="margin-top:4px">风险分值 <b>${cell.score}</b>（告警 ${cell.count} 条${drillNote}）</div>`,
          ].join('');
        },
      },
      grid: { left: 8, right: 16, top: 16, bottom: '25%', containLabel: true },
      xAxis: {
        type: 'category',
        data: TIME_BUCKETS.map((bucket) => `${bucket.label}`),
        splitArea: { show: true },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        data: model.buildings,
        splitArea: { show: true },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: '#CBD5E1' } },
        axisLabel: { fontSize: 11 },
      },
      visualMap: {
        min: 0,
        max: model.maxScore,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        text: ['高风险', '低风险'],
        textStyle: { fontSize: 11, color: '#64748B' },
        inRange: { color: RISK_COLORS },
      },
      series: [
        {
          name: '风险分值',
          type: 'heatmap',
          data: cells.map((cell) => [cell.bucket, cell.building, cell.score]),
          label: {
            show: true,
            fontSize: 10,
            color: '#334155',
            formatter: (params: CallbackDataParams) => {
              const value = Array.isArray(params.value)
                ? Number(params.value[2])
                : Number(params.value);
              return value > 0 ? String(value) : '';
            },
          },
          emphasis: {
            itemStyle: { borderColor: '#dffcf1', borderWidth: 1 },
          },
        },
      ],
    };
  }, [model]);

  if (model.buildings.length === 0) {
    return (
      <Panel title="楼栋 × 时段风险热力图">
        <EmptyState
          title="暂无风险数据"
          description="当前范围内还没有告警记录，可先到实时监控注入一次模拟告警，热力图会即时聚合。"
          icon={<Inbox className="size-4" />}
        />
      </Panel>
    );
  }

  return (
    <Panel
      title="楼栋 × 时段风险热力图"
      subtitle="分值 = 告警等级加权（L3 3 / L2 2 / L1 1）+ 同校区演练加权；时段按 6 桶聚合"
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          {model.totalEvents} 条告警 · 峰值 {model.maxScore}
        </span>
      }
    >
      <div className="px-2 pt-3 pb-1">
        <ReactECharts
          option={option}
          theme="ud"
          className="h-[360px] w-full"
          style={{ height: 360, width: '100%' }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        <span>横轴：6 个时段桶</span>
        <span>纵轴：校区楼栋</span>
        <span>色阶：浅蓝 → 青 → 应急绿 → 琥珀 → 告警红</span>
      </div>
      {topBuildings.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3">
          <span className="text-[11px] text-muted-foreground">高风险楼栋</span>
          {topBuildings.map(([building, score]) => (
            <Button
              key={building}
              size="sm"
              variant="outline"
              onClick={() => setInspectAt(building)}
            >
              <ClipboardList className="size-3.5" />
              {building} <span className="tnum">{score}</span> · 排巡检
            </Button>
          ))}
        </div>
      ) : null}
      <InspectionDialog
        open={inspectAt !== null}
        onOpenChange={(open) => {
          if (!open) setInspectAt(null);
        }}
        defaultLocation={inspectAt ?? ''}
      />
    </Panel>
  );
};

export default RiskHeatmapTab;
