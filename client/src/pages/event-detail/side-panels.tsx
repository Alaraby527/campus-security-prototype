import React from 'react';
import { MapPin, ScrollText, ScanEye } from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { formatDateTime, matchPlan } from '@/pages/alerts/utils';
import { TYPE_LABELS } from '@/store/labels';
import type {
  EmergencyPlan,
  SecurityEvent,
  SensorState,
} from '@/store/types';

type SensorTone = 'ok' | 'alarm' | 'offline';

const TONE_DOT: Record<SensorTone, string> = {
  ok: 'bg-status-online',
  alarm: 'bg-status-l3',
  offline: 'bg-status-offline',
};

const TONE_TEXT: Record<SensorTone, string> = {
  ok: 'text-foreground',
  alarm: 'text-status-l3',
  offline: 'text-muted-foreground',
};

const SMOKE_MAP: Record<SensorState['smoke'], { label: string; tone: SensorTone }> = {
  normal: { label: '正常', tone: 'ok' },
  triggered: { label: '报警', tone: 'alarm' },
  offline: { label: '离线', tone: 'offline' },
};

const TEMP_MAP: Record<SensorState['temp'], { label: string; tone: SensorTone }> = {
  normal: { label: '正常', tone: 'ok' },
  high: { label: '高温', tone: 'alarm' },
  offline: { label: '离线', tone: 'offline' },
};

const MANUAL_MAP: Record<SensorState['manual'], { label: string; tone: SensorTone }> = {
  idle: { label: '待触发', tone: 'ok' },
  pressed: { label: '已按下', tone: 'alarm' },
  offline: { label: '离线', tone: 'offline' },
};

interface SensorRow {
  label: string;
  statusLabel: string;
  tone: SensorTone;
  extra?: string;
}

export const SensorPanel: React.FC<{ sensors: SensorState }> = ({ sensors }) => {
  const rows: SensorRow[] = [
    {
      label: '烟雾探测',
      statusLabel: SMOKE_MAP[sensors.smoke].label,
      tone: SMOKE_MAP[sensors.smoke].tone,
    },
    {
      label: '温度探测',
      statusLabel: TEMP_MAP[sensors.temp].label,
      tone: TEMP_MAP[sensors.temp].tone,
      extra: `${sensors.tempValue}℃`,
    },
    {
      label: '手动报警',
      statusLabel: MANUAL_MAP[sensors.manual].label,
      tone: MANUAL_MAP[sensors.manual].tone,
    },
  ];

  return (
    <Panel title="传感器状态" subtitle="消防与手报联动状态">
      <ul>
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5 text-[12px] last:border-b-0"
          >
            <span className="inline-flex items-center gap-2">
              <span
                className={cn('h-1.5 w-1.5 rounded-full', TONE_DOT[row.tone])}
                aria-hidden
              />
              <span className="text-muted-foreground">{row.label}</span>
            </span>
            <span className="flex items-center gap-2">
              {row.extra ? (
                <span className="text-[11px] text-muted-foreground tnum">
                  {row.extra}
                </span>
              ) : null}
              <span className={cn('text-[11px]', TONE_TEXT[row.tone])}>
                {row.statusLabel}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
};

export const VlmPanel: React.FC<{ event: SecurityEvent }> = ({ event }) => (
  <Panel title="VLM 复核" subtitle="多模态二次确认结论">
    {event.vlm ? (
      <div className="space-y-3 p-4">
        <p className="text-[13px] leading-relaxed">{event.vlm.conclusion}</p>
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <ScanEye className="size-3.5" />
          复核置信度
          <span className="text-foreground tnum">
            {event.vlm.confidence.toFixed(2)}
          </span>
        </p>
        <ul className="space-y-1.5 border-t border-border/60 pt-2.5">
          {event.vlm.basis.map((item) => (
            <li
              key={item}
              className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground"
            >
              <span
                className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary"
                aria-hidden
              />
              {item}
            </li>
          ))}
        </ul>
      </div>
    ) : (
      <EmptyState
        title="VLM 复核未触发"
        description="未触发 VLM 复核（L1 仅记录 / L3 自动处置），本次告警无二次复核依据。"
        icon={<ScanEye className="size-4" />}
      />
    )}
  </Panel>
);

interface PlanPanelProps {
  event: SecurityEvent;
  plans: EmergencyPlan[];
}

export const PlanPanel: React.FC<PlanPanelProps> = ({ event, plans }) => {
  const plan = matchPlan(plans, event);
  const matchedBy = !plan
    ? ''
    : plan.buildingId === event.buildingId
      ? plan.type === event.type
        ? '同校区、同楼栋、同事件类型'
        : '同校区、同楼栋（相近类型预案）'
      : plan.type === event.type
        ? '同校区、同事件类型（跨楼栋备用预案）'
        : '同校区、相近类型（跨楼栋备用预案）';

  return (
    <Panel
      title="引用预案"
      subtitle={plan ? plan.title : '按楼栋与事件类型匹配'}
      extra={
        plan ? (
          <span className="text-[11px] text-muted-foreground tnum">{plan.id}</span>
        ) : null
      }
    >
      {plan ? (
        <div className="space-y-3 p-4">
          <div>
            <p className="text-[10px] tracking-wide text-muted-foreground">疏散路线</p>
            <ol className="mt-1.5 space-y-1.5">
              {plan.route.map((step, index) => (
                <li key={step} className="flex items-start gap-2 text-[11px]">
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border text-[9px] text-muted-foreground tnum">
                    {index + 1}
                  </span>
                  <span className="leading-relaxed text-foreground/90">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="border-t border-border/60 pt-2.5">
            <p className="text-[10px] tracking-wide text-muted-foreground">集合点</p>
            <ul className="mt-1.5 space-y-1">
              {plan.assemblyPoints.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-1.5 text-[11px] text-foreground/90"
                >
                  <MapPin className="mt-0.5 size-3 shrink-0 text-primary" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border/60 pt-2.5">
            <p className="text-[10px] tracking-wide text-muted-foreground">预置广播词</p>
            <p className="mt-1.5 rounded-sm border border-border/70 bg-background/40 px-2.5 py-2 text-[11px] leading-relaxed text-foreground/90">
              {plan.broadcast}
            </p>
          </div>

          <div className="border-t border-border/60 pt-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">引用来源</p>
            <p className="mt-1 rounded-sm border border-border bg-muted/30 px-2.5 py-2 text-[12px] leading-relaxed">
              预案条目 <span className="font-mono tnum">{plan.id}</span> ·{' '}
              {plan.title}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              命中依据：{matchedBy}；路线、集合点与广播词均摘自该预案原文，最近更新{' '}
              <span className="tnum">{formatDateTime(plan.updatedAt)}</span>。
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              说明：仅按预案库规则匹配原文，不调用外部大模型；现场情况变化时以学校安全负责人判断为准。
            </p>
          </div>
        </div>
      ) : (
        <EmptyState
          title="未匹配到预案"
          description={`当前楼栋与事件类型（${TYPE_LABELS[event.type]}）暂无预案，可前往预防中心补充。`}
          icon={<ScrollText className="size-4" />}
        />
      )}
    </Panel>
  );
};
