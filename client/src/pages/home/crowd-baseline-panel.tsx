import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Users } from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';

/** 首页卡片：最近一次人群识别的人数、历史同时段基线与越线预测 */
export const CrowdBaselineCard: React.FC = () => {
  const { visibleEvents } = useAppStore();

  const latest = useMemo(
    () =>
      [...visibleEvents]
        .filter((event) => event.crowdContext)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0],
    [visibleEvents],
  );

  const context = latest?.crowdContext;
  const baseline = context?.baseline;
  const samples = baseline?.samples ?? 0;
  const warming = !baseline || samples < 12 || baseline.scope === 'warming';

  return (
    <Panel
      title="客流基线与拥堵预测"
      subtitle="对比该点位历史同时段，人多不等于异常"
      extra={
        latest ? (
          <Link
            to={`/alerts?focus=${latest.id}`}
            className="text-[11px] text-primary hover:underline"
          >
            查看事件
          </Link>
        ) : null
      }
    >
      {!context ? (
        <EmptyState
          title="暂无人群识别数据"
          description="触发一次人群场景后，这里会显示当前人数与该点位历史同时段的对比。"
          icon={<Users className="size-4" />}
        />
      ) : (
        <div className="space-y-3 p-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] text-muted-foreground">
                {latest?.areaName} · {context.period ?? '时段未知'}
              </p>
              <p className="mt-1 text-[22px] leading-none font-semibold tnum">
                {context.count ?? '—'}
                <span className="ml-1 text-[11px] font-normal text-muted-foreground">人</span>
              </p>
            </div>
            <div className="text-right text-[11px] text-muted-foreground">
              <p>时段阈值 {context.limit ?? '—'} 人</p>
              <p className="mt-0.5">
                历史 P90{' '}
                {typeof baseline?.p90 === 'number' ? `${baseline.p90} 人` : '积累中'}
              </p>
            </div>
          </div>
          <p className="flex items-start gap-1.5 border-t border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
            <Activity className="mt-0.5 size-3.5 shrink-0 text-primary" />
            {context.reason ?? '未触发人群规则'}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {typeof context.forecast?.eta_s === 'number'
              ? `预测：按当前趋势约 ${Math.round(context.forecast.eta_s)} 秒后达到提醒线`
              : warming
                ? `基线样本 ${samples} 条，满 12 条后启用偏离判断`
                : '预测：当前无持续增长趋势'}
          </p>
        </div>
      )}
    </Panel>
  );
};
