import React from 'react';
import { useNavigate } from 'react-router-dom';

import { Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import {
  GRADE_LABELS,
  formatDelta,
  formatDuration,
  formatPercent,
  type CampusGrade,
  type CampusStat,
} from './metrics';

const GRADE_STYLES: Record<CampusGrade, string> = {
  good: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
  watch: 'border-status-l2/35 bg-status-l2/10 text-status-l2',
  risk: 'border-status-l3/35 bg-status-l3/10 text-status-l3',
};

const GradeTag: React.FC<{ grade: CampusGrade }> = ({ grade }) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
      GRADE_STYLES[grade],
    )}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    {GRADE_LABELS[grade]}
  </span>
);

interface CampusCompareTableProps {
  stats: CampusStat[];
  overall: CampusStat;
}

const HEAD_CELL =
  'px-3 py-2 text-left text-[11px] font-medium whitespace-nowrap text-muted-foreground';
const CELL = 'px-3 py-2 text-[12.5px] whitespace-nowrap';

export const CampusCompareTable: React.FC<CampusCompareTableProps> = ({
  stats,
  overall,
}) => {
  const rows: CampusStat[] = [...stats, overall];
  const navigate = useNavigate();
  const { setActiveCampus } = useAppStore();
  const drillDown = (campusId: string): void => {
    setActiveCampus(campusId);
    navigate('/alerts');
  };

  return (
    <Panel
      title="校区指标对比"
      subtitle="数据由事件库实时计算 · 闭环率按已结束事件、误报率按全部告警 · 环比以上月同期为基数"
      bodyClassName="overflow-x-auto"
    >
      <div className="divide-y divide-border md:hidden">
        {rows.map((row) => {
          const isTotal = row.campusId === 'all';
          const delta = row.monthDelta;
          const deltaTone =
            delta === null || delta === 0
              ? 'text-muted-foreground'
              : delta > 0
                ? 'text-status-l3'
                : 'text-status-online';
          return (
            <button
              key={`mobile-${row.campusId}`}
              type="button"
              onClick={() => drillDown(row.campusId)}
              className={cn(
                'block w-full px-4 py-3 text-left transition-colors hover:bg-accent/40',
                isTotal && 'bg-muted/20',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-[14px] font-medium">
                  {isTotal ? '两校区合计' : row.campusName}
                </span>
                <GradeTag grade={row.grade} />
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2 text-[12px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">本月告警</span>
                  <span className="font-medium tnum">{row.monthCount}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">累计告警</span>
                  <span className="font-medium tnum">{row.total}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">平均响应</span>
                  <span className="font-medium tnum">{formatDuration(row.avgResponse)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">闭环率</span>
                  <span className="font-medium tnum">{formatPercent(row.closeRate)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">误报率</span>
                  <span className="font-medium tnum">{formatPercent(row.falseAlarmRate)}</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">本月环比</span>
                  <span className={cn('font-medium tnum', deltaTone)}>
                    {delta === null ? '—' : formatDelta(delta, ' 条')}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="hidden md:block">
      <table className="w-full min-w-[700px] border-collapse">
        <thead className="bg-muted/30">
          <tr>
            <th className={HEAD_CELL}>校区</th>
            <th className={cn(HEAD_CELL, 'text-right')}>告警数（累计）</th>
            <th className={cn(HEAD_CELL, 'text-right')}>本月告警</th>
            <th className={cn(HEAD_CELL, 'text-right')}>平均响应</th>
            <th className={cn(HEAD_CELL, 'text-right')}>闭环率</th>
            <th className={cn(HEAD_CELL, 'text-right')}>误报率</th>
            <th className={cn(HEAD_CELL, 'text-right')}>本月环比</th>
            <th className={HEAD_CELL}>状态</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isTotal = row.campusId === 'all';
            const delta = row.monthDelta;
            const deltaTone =
              delta === null || delta === 0
                ? 'text-muted-foreground'
                : delta > 0
                  ? 'text-status-l3'
                  : 'text-status-online';
            return (
              <tr
                key={row.campusId}
                onClick={() => drillDown(row.campusId)}
                title={`查看${isTotal ? '全部校区' : row.campusName}告警`}
                className={cn(
                  'cursor-pointer border-t border-border transition-colors hover:bg-accent/40',
                  isTotal && 'bg-muted/20',
                )}
              >
                <td className={CELL}>
                  <span className="font-medium">
                    {isTotal ? '两校区合计' : row.campusName}
                  </span>
                  {isTotal ? (
                    <span className="ml-2 text-[11px] text-muted-foreground">
                      运营总览
                    </span>
                  ) : null}
                </td>
                <td className={cn(CELL, 'text-right tnum')}>{row.total}</td>
                <td className={cn(CELL, 'text-right tnum')}>{row.monthCount}</td>
                <td className={cn(CELL, 'text-right tnum')}>
                  {formatDuration(row.avgResponse)}
                </td>
                <td className={cn(CELL, 'text-right tnum')}>
                  {formatPercent(row.closeRate)}
                </td>
                <td className={cn(CELL, 'text-right tnum')}>
                  {formatPercent(row.falseAlarmRate)}
                </td>
                <td className={cn(CELL, 'text-right tnum', deltaTone)}>
                  {delta === null ? (
                    <span className="text-[11px] text-muted-foreground">
                      上月无数据
                    </span>
                  ) : (
                    formatDelta(delta, ' 条')
                  )}
                </td>
                <td className={CELL}>
                  <GradeTag grade={row.grade} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>
    </Panel>
  );
};
