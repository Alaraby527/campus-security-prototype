import React from 'react';
import { BatteryMedium, Signal, Wifi } from 'lucide-react';

import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';

const formatClock = (ms: number): string => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface PhoneFrameProps {
  children: React.ReactNode;
  className?: string;
}

export const PhoneFrame: React.FC<PhoneFrameProps> = ({ children, className }) => {
  const now = useNow(30000);

  return (
    <div className={cn('mx-auto w-full max-w-[375px]', className)}>
      <div className="relative rounded-[36px] border border-border bg-card p-2.5 shadow-[0_28px_70px_-34px_rgba(15_23_42_0.35)]">
        <div className="relative flex h-[812px] max-h-[calc(100vh-200px)] min-h-[520px] flex-col overflow-hidden rounded-[28px] border border-border/70 bg-background">
          <div className="pointer-events-none absolute left-1/2 top-1.5 z-20 h-5 w-28 -translate-x-1/2 rounded-full border border-border/60 bg-card" />

          <div className="flex shrink-0 items-center justify-between px-5 pb-1 pt-2 text-[11px] text-muted-foreground tnum">
            <span>{formatClock(now)}</span>
            <span className="flex items-center gap-1" aria-hidden>
              <Signal className="size-3" />
              <Wifi className="size-3" />
              <BatteryMedium className="size-3.5" />
            </span>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>

          <div className="flex shrink-0 justify-center pb-2 pt-1.5">
            <span className="h-1 w-24 rounded-full bg-border" aria-hidden />
          </div>
        </div>
      </div>
    </div>
  );
};
