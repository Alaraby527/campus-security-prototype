import React from 'react';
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
}) => {
  const TrendIcon =
    trend === 'up' ? ArrowUpRight : trend === 'down' ? ArrowDownRight : Minus;
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg border bg-card p-4 transition-colors duration-200',
        accent
          ? 'border-primary/35 bg-primary/[0.06] hover:border-primary/55'
          : 'border-border hover:border-border/80 hover:bg-accent/40',
      )}
      data-ai-section-type="card-stat"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <span
          className={cn(
            'flex size-7 items-center justify-center rounded-sm border',
            accent
              ? 'border-primary/40 bg-primary/10 text-primary'
              : 'border-border bg-muted/60 text-muted-foreground',
          )}
        >
          {icon}
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="font-display text-[32px] font-semibold leading-none tnum">
          {value}
        </span>
        {unit ? (
          <span className="text-xs text-muted-foreground">{unit}</span>
        ) : null}
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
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
};
