import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

import { cn } from '@/lib/utils';

export type MetricTone = 'default' | 'danger' | 'warning' | 'success' | 'info' | 'violet';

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
  tone?: MetricTone;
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
  tone = 'default',
  to,
  className,
}) => {
  const TrendIcon =
    trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : Minus;
  const toneCard: Record<Exclude<MetricTone, 'default'>, string> = {
    danger:
      'border-status-l3/25 bg-gradient-to-br from-status-l3/[0.10] via-card to-card hover:border-status-l3/45',
    warning:
      'border-status-l2/25 bg-gradient-to-br from-status-l2/[0.10] via-card to-card hover:border-status-l2/45',
    success:
      'border-status-online/25 bg-gradient-to-br from-status-online/[0.10] via-card to-card hover:border-status-online/45',
    info: 'border-info/25 bg-gradient-to-br from-info/[0.10] via-card to-card hover:border-info/45',
    violet:
      'border-chart-5/25 bg-gradient-to-br from-chart-5/[0.10] via-card to-card hover:border-chart-5/45',
  };
  const toneIcon: Record<Exclude<MetricTone, 'default'>, string> = {
    danger: 'border-status-l3/20 bg-status-l3 text-white',
    warning: 'border-status-l2/20 bg-status-l2 text-white',
    success: 'border-status-online/20 bg-status-online text-white',
    info: 'border-info/20 bg-info text-white',
    violet: 'border-chart-5/20 bg-chart-5 text-white',
  };
  const toneValue: Record<MetricTone, string> = {
    default: 'text-foreground',
    danger: 'text-status-l3',
    warning: 'text-status-l2',
    success: 'text-status-online',
    info: 'text-info',
    violet: 'text-chart-5',
  };
  const hasTone = tone !== 'default';
  const card = (
    <div
      className={cn(
        'relative h-full overflow-hidden rounded-xl border p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-4',
        hasTone
          ? toneCard[tone]
          : accent
            ? 'border-primary/30 bg-gradient-to-br from-primary/[0.09] via-card to-info/[0.07] hover:border-primary/50'
            : 'border-border bg-card hover:border-primary/30',
      )}
      data-ai-section-type="card-stat"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="text-[12px] text-muted-foreground sm:text-xs">{label}</div>
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-sm border',
            hasTone
              ? toneIcon[tone]
              : accent
                ? 'border-primary/30 bg-gradient-to-br from-primary to-info text-white shadow-sm'
                : 'border-primary/15 bg-primary/[0.07] text-primary',
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5 sm:mt-3">
        <span
          className={cn(
            'font-display text-[26px] font-semibold leading-none tracking-tight tnum sm:text-[32px]',
            toneValue[tone],
          )}
        >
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
