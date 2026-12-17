import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

import { cn } from '@/lib/utils';

interface MetricCardProps {
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  trend?: 'up' | 'down' | 'flat';
  trendLabel?: string;
  trendGood?: boolean;
  icon: React.ReactNode;
  accent?: boolean;
  /** 状态色：danger 未处理 / warning 待办 / success 已通过；只染左侧色条、图标和数字 */
  tone?: 'danger' | 'warning' | 'success';
  to?: string;
  className?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  unit,
  hint,
  trend,
  trendLabel,
  trendGood = true,
  icon,
  accent = false,
  tone,
  to,
  className,
}) => {
  const toneStyle = tone
    ? {
        danger: { bar: 'border-l-status-l3', icon: 'border-status-l3/25 bg-status-l3/10 text-status-l3', value: 'text-status-l3' },
        warning: { bar: 'border-l-status-l2', icon: 'border-status-l2/25 bg-status-l2/10 text-status-l2', value: 'text-status-l2' },
        success: { bar: 'border-l-status-closed', icon: 'border-status-closed/25 bg-status-closed/10 text-status-closed', value: 'text-status-closed' },
      }[tone]
    : null;
  const TrendIcon =
    trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : Minus;
  const card = (
    <div
      className={cn(
        'relative h-full overflow-hidden rounded-xl border p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-4',
        accent
          ? 'border-primary/30 bg-gradient-to-br from-primary/[0.09] via-card to-info/[0.07] hover:border-primary/50'
          : 'border-border bg-card hover:border-primary/30',
        toneStyle && cn('border-l-4', toneStyle.bar),
      )}
      data-ai-section-type="card-stat"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="text-[12px] text-muted-foreground sm:text-xs">{label}</div>
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-sm border',
            toneStyle
              ? toneStyle.icon
              : accent
                ? 'border-primary/30 bg-gradient-to-br from-primary to-info text-white shadow-sm'
                : 'border-primary/15 bg-primary/[0.07] text-primary',
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5 sm:mt-3">
        <span className={cn('font-display text-[26px] font-semibold leading-none tracking-tight tnum sm:text-[32px]', toneStyle ? toneStyle.value : 'text-foreground')}>
          {value}
        </span>
        {unit ? (
          <span className="text-[11px] text-muted-foreground sm:text-xs">{unit}</span>
        ) : null}
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground sm:mt-3">
        <span className="truncate">{hint}</span>
        {trendLabel ? (
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-0.5 tnum',
              trend === 'flat'
                ? 'text-muted-foreground'
                : trendGood
                  ? 'text-status-online'
                  : 'text-status-l3',
            )}
          >
            <TrendIcon className="size-3" />
            {trendLabel}
          </span>
        ) : null}
      </div>
    </div>
  );
  if (to) {
    return (
      <Link
        to={to}
        className={cn(
          'block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        aria-label={`${label} ${value}${unit ?? ''}，点击查看`}
      >
        {card}
      </Link>
    );
  }
  return className ? <div className={className}>{card}</div> : card;
};
