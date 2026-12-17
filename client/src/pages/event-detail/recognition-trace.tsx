import React from 'react';
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  ScanSearch,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { TYPE_LABELS } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';

import { clockOf, dateOf } from './helpers';

type StepState = 'done' | 'pending' | 'skipped' | 'attention';

interface TraceStep {
  label: string;
  state: StepState;
  stateLabel: string;
  summary: string;
  detail: string;
}

const STATE_STYLE: Record<StepState, string> = {
  done: 'border-primary/35 bg-primary/10 text-primary',
  pending: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  skipped: 'border-border bg-muted/60 text-muted-foreground',
  attention: 'border-status-l3/40 bg-status-l3/10 text-status-l3',
};

const sensorSummary = (event: SecurityEvent): string => {
  const active: string[] = [];
  if (event.sensors.smoke === 'triggered') active.push('烟感报警');
  if (event.sensors.temp === 'high') {
    active.push(`温度 ${event.sensors.tempValue}℃（高温）`);
  }
  if (event.sensors.manual === 'pressed') active.push('手动报警已按下');

  const parts: string[] = [];
  if (typeof event.density === 'number') {
    parts.push(`区域密度 ${event.density} 人/㎡`);
  }
  if (active.length > 0) {
    parts.push(active.join('、'));
  } else if (event.type === 'fire' || event.type === 'smoke') {
    parts.push('消防传感器未触发，以画面识别结果为主');
  } else {
    parts.push('未触发跨传感器校验，按画面与场景规则判定');
  }
  return parts.join('；');
};

const humanStep = (event: SecurityEvent): TraceStep => {
  switch (event.status) {
    case 'pending':
    case 'observing':
      return {
        label: '人工确认',
        state: 'pending',
        stateLabel: '待人工确认',
        summary: '等待学校安全负责人核对画面与依据',
        detail: '确认前不会进入正式派单或报告闭环；如判断有误，可记录误报原因。',
      };
    case 'dispatched':
      return {
        label: '人工确认',
        state: 'done',
        stateLabel: '已确认',
        summary: '已确认为真实事件，正在处置',
        detail: '后续派单、到场与反馈记录会继续追加到事件时间线。',
      };
    case 'cleared':
      return {
        label: '人工确认',
        state: 'done',
        stateLabel: '已消警',
        summary: '现场处置完成，等待生成事件报告',
        detail: '生成报告后事件进入已处理完状态，完成业务闭环。',
      };
    case 'closed':
      return {
        label: '人工确认',
        state: 'done',
        stateLabel: '已闭环',
        summary: '事件报告已生成并归档',
        detail: '完整处置过程可在时间线与事件报告中追溯。',
      };
    case 'false_alarm':
      return {
        label: '人工确认',
        state: 'done',
        stateLabel: '已标误报',
        summary: `已标记误报${event.falseAlarmReason ? `：${event.falseAlarmReason}` : ''}`,
        detail: '误报原因保留在事件记录中，用于后续阈值和模型优化。',
      };
  }
};

const buildSteps = (event: SecurityEvent): TraceStep[] => [
  {
    label: '识别触发',
    state: 'done',
    stateLabel: '已触发',
    summary: `${TYPE_LABELS[event.type]} · ${event.source}`,
    detail: event.triggerReason,
  },
  {
    label: '规则校验',
    state:
      event.sensors.smoke === 'triggered' ||
      event.sensors.temp === 'high' ||
      event.sensors.manual === 'pressed'
        ? 'attention'
        : 'done',
    stateLabel:
      event.sensors.smoke === 'triggered' ||
      event.sensors.temp === 'high' ||
      event.sensors.manual === 'pressed'
        ? '发现联动信号'
        : '按场景规则',
    summary: sensorSummary(event),
    detail: '画面识别结果与区域、时段、等级阈值及可用传感器信号共同决定是否继续流转。',
  },
  event.vlm
    ? {
        label: '二次复核',
        state: 'done',
        stateLabel: '已完成',
        summary: event.vlm.conclusion,
        detail: `复核可信度 ${Math.round(event.vlm.confidence * 100)}%；依据：${event.vlm.basis.join('；')}`,
      }
    : {
        label: '二次复核',
        state: 'skipped',
        stateLabel: '未触发',
        summary: '本次未触发多模态二次复核',
        detail: '按当前等级规则直接进入记录或人工确认，不把未执行的复核写成已完成。',
      },
  humanStep(event),
];

export const RecognitionTracePanel: React.FC<{ event: SecurityEvent }> = ({ event }) => {
  const steps = buildSteps(event);
  const createdAt = new Date(event.createdAt);

  return (
    <details className="fold-panel rounded-lg border border-border bg-card">
      <summary className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/35">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-muted/45 text-primary">
          <ScanSearch className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-medium text-foreground">
            识别与复核记录
          </span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            从画面触发到人工确认，共 {steps.length} 个环节
          </span>
        </span>
        <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">
          {event.vlm ? '已做二次复核' : '按规则直接流转'}
        </span>
        <ChevronRight className="fold-chevron size-4 shrink-0 text-muted-foreground transition-transform" />
      </summary>

      <div className="border-t border-border px-4 pb-1 pt-3">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground tnum">
          <Clock3 className="size-3.5" />
          触发时间 {dateOf(event.createdAt)} {clockOf(createdAt.toISOString())}
        </p>

        <ol className="mt-1">
          {steps.map((step, index) => (
            <li
              key={step.label}
              className="flex items-start gap-3 border-b border-border/60 py-3 last:border-b-0"
            >
              <span
                className={cn(
                  'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border',
                  STATE_STYLE[step.state],
                )}
                aria-hidden
              >
                {step.state === 'done' ? (
                  <CircleCheck className="size-3.5" />
                ) : step.state === 'attention' ? (
                  <CircleAlert className="size-3.5" />
                ) : (
                  <span className="text-[11px] font-medium tnum">{index + 1}</span>
                )}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[12px] font-medium text-foreground">
                    {step.label}
                  </span>
                  <span className="rounded-sm border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {step.stateLabel}
                  </span>
                </div>
                <p className="mt-1 text-[12px] leading-relaxed text-foreground/90">
                  {step.summary}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {step.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
};
