import React from 'react';
import { Check } from 'lucide-react';

import { Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import type { EventStatus } from '@/store/types';

interface FlowStep {
  key: 'pending' | 'observing' | 'dispatched' | 'cleared' | 'closed';
  label: string;
}

const FLOW: FlowStep[] = [
  { key: 'pending', label: '待确认' },
  { key: 'observing', label: '观察中' },
  { key: 'dispatched', label: '处置中' },
  { key: 'cleared', label: '已消警' },
  { key: 'closed', label: '已闭环' },
];

const stepIndexOf = (status: EventStatus): number => {
  switch (status) {
    case 'pending':
      return 0;
    case 'observing':
      return 1;
    case 'dispatched':
      return 2;
    case 'cleared':
      return 3;
    case 'closed':
      return 4;
    default:
      return -1;
  }
};

interface StatusFlowPanelProps {
  status: EventStatus;
}

export const StatusFlowPanel: React.FC<StatusFlowPanelProps> = ({ status }) => {
  const currentIndex = stepIndexOf(status);

  return (
    <Panel title="状态流转" subtitle="待确认 → 观察中 → 处置中 → 已消警 → 已闭环">
      {currentIndex < 0 ? (
        <p className="px-4 py-4 text-[11px] leading-relaxed text-muted-foreground">
          该事件已标记误报，流程在「待确认」节点终止，不进入消警与闭环。
        </p>
      ) : (
        <div className="px-4 py-4">
          <ol className="flex items-start">
            {FLOW.map((step, index) => {
              const done = index < currentIndex;
              const current = index === currentIndex;
              return (
                <li
                  key={step.key}
                  className="relative flex flex-1 flex-col items-center text-center"
                >
                  {index < FLOW.length - 1 ? (
                    <span
                      className={cn(
                        'absolute left-1/2 top-[11px] h-px w-full',
                        done ? 'bg-status-online/70' : 'bg-border',
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      'relative z-10 flex size-[22px] items-center justify-center rounded-full border text-[10px] tnum',
                      done
                        ? 'border-status-online bg-status-online text-background'
                        : current
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-card text-muted-foreground',
                    )}
                  >
                    {done ? <Check className="size-3" /> : index + 1}
                  </span>
                  <span
                    className={cn(
                      'mt-2 text-[11px]',
                      current
                        ? 'font-medium text-foreground'
                        : done
                          ? 'text-foreground/80'
                          : 'text-muted-foreground',
                    )}
                  >
                    {step.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Panel>
  );
};
