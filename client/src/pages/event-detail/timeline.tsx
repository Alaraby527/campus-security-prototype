import React from 'react';
import { Clock } from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import type { EventStatus, SecurityEvent } from '@/store/types';

const NEXT_STEP: Partial<Record<EventStatus, string>> = {
  pending: '确认事件，或标记误报 / 转现场核查',
  observing: '观察结束后确认事件，或转现场核查',
  dispatched: '等待现场回传，必要时消警',
  cleared: '生成事件报告完成闭环',
};

interface TimelinePanelProps {
  event: SecurityEvent;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({ event }) => {
  const nextStep = NEXT_STEP[event.status];
  return (
  <Panel
    title="处置时间线"
    subtitle="触发 → 复核 → 确认 → 广播 → 派单 → 到场 → 消警"
    extra={
      <span className="text-[11px] text-muted-foreground tnum">
        {event.timeline.length} 个节点
      </span>
    }
  >
    {event.timeline.length > 0 ? (
      <ol className="px-4 py-4">
        {event.timeline.map((node, index) => {
          const isLast = index === event.timeline.length - 1;
          return (
            <li key={node.id} className="relative flex gap-3 pb-4 last:pb-0">
              {!isLast ? (
                <span
                  className="absolute left-[5px] top-4 h-full w-px bg-border"
                  aria-hidden
                />
              ) : null}
              <span
                className={cn(
                  'relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full border-2',
                  node.done
                    ? 'border-status-online bg-status-online'
                    : 'border-border bg-card',
                )}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="text-[13px] font-medium">{node.title}</p>
                  <span className="text-[11px] text-muted-foreground">
                    {node.actor}
                  </span>
                  {node.done ? null : (
                    <span className="rounded-sm border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      待执行
                    </span>
                  )}
                </div>
                {node.note ? (
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {node.note}
                  </p>
                ) : null}
                <p className="mt-1 text-[10px] text-muted-foreground/80 tnum">
                  {node.date} {node.time}
                </p>
              </div>
            </li>
          );
        })}
        {nextStep ? (
          <li className="relative flex gap-3">
            <span
              className="mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-dashed border-border"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] text-muted-foreground">
                下一步：{nextStep}
              </p>
            </div>
          </li>
        ) : null}
      </ol>
    ) : (
      <EmptyState
        title="暂无处置节点"
        description="该事件尚未产生处置记录，确认事件后系统会自动写入时间线。"
        icon={<Clock className="size-4" />}
      />
    )}
  </Panel>
  );
};
