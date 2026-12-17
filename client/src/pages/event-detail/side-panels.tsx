import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  MapPin,
  Phone,
  ScanEye,
  ScrollText,
  TrendingUp,
  Users,
} from 'lucide-react';

import { EmptyState, Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { formatDateTime, matchPlan } from '@/pages/alerts/utils';
import { fetchDispatch, type DispatchResult } from '@/store/api-bridge';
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
export const CrowdBaselinePanel: React.FC<{ event: SecurityEvent }> = ({ event }) => {
  const context = event.crowdContext;
  if (!context) return null;

  const baseline = context.baseline;
  const samples = baseline?.samples ?? 0;
  const warming = !baseline || samples < 12 || baseline.scope === 'warming';
  const rows = [
    {
      label: '当前人数',
      value: typeof context.count === 'number' ? `${context.count} 人` : '—',
    },
    {
      label: '时段阈值',
      value: typeof context.limit === 'number' ? `${context.limit} 人` : '—',
    },
    {
      label: '历史中位 P50',
      value: typeof baseline?.p50 === 'number' ? `${baseline.p50} 人` : '积累中',
    },
    {
      label: '历史高位 P90',
      value: typeof baseline?.p90 === 'number' ? `${baseline.p90} 人` : '积累中',
    },
  ];

  return (
    <Panel
      title="人群基线与预测"
      subtitle={context.period ? `${context.period} · 该点位历史同时段` : '该点位历史同时段'}
    >
      {warming ? (
        <EmptyState
          title="历史样本积累中"
          description={`已记录 ${samples} 条同期样本，满 12 条后启用基线对比，当前按固定时段阈值判断。`}
          icon={<Users className="size-4" />}
        />
      ) : (
        <div className="space-y-3 p-4">
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-[11px]">
            {rows.map((row) => (
              <div key={row.label}>
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="mt-0.5 text-[12px] tnum">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
            {context.reason ?? '未触发人群规则'}
          </p>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-primary" />
            {typeof context.forecast?.eta_s === 'number'
              ? `按当前增长趋势，预计 ${Math.round(context.forecast.eta_s)} 秒后达到提醒线。`
              : '当前无持续增长趋势，暂不预测越线时间。'}
          </p>
          <p className="text-[10px] text-muted-foreground">
            基线口径：
            {baseline?.scope === 'weekday' ? '按星期分组' : '按时段合并'}，近 {samples} 条同期样本
          </p>
        </div>
      )}
    </Panel>
  );
};

export const DispatchPanel: React.FC<{ event: SecurityEvent }> = ({ event }) => {
  const [data, setData] = useState<DispatchResult | null>(null);

  useEffect(() => {
    if (!event.external) return;
    let alive = true;
    const load = async () => {
      const result = await fetchDispatch(event.id);
      if (alive) setData(result);
    };
    void load();
    const timer = window.setInterval(load, 10000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [event.id, event.external]);

  if (!event.external) {
    return (
      <Panel title="处置可达性" subtitle="手环定位与到场时间">
        <EmptyState
          title="未接入手环定位"
          description="该事件来自本地演示数据，没有保安位置上报，无法评估到场时间。"
          icon={<MapPin className="size-4" />}
        />
      </Panel>
    );
  }

  if (!data) {
    return (
      <Panel title="处置可达性" subtitle="手环定位与到场时间">
        <EmptyState
          title="正在获取保安位置"
          description="识别服务未返回可达性数据，请确认 8003 服务与 guards.json 已就绪。"
          icon={<MapPin className="size-4" />}
        />
      </Panel>
    );
  }

  const best = data.best;
  const numbers = (event.contacts ?? []).map((contact) => contact.number);
  return (
    <Panel
      title="处置可达性"
      subtitle={`${data.level} 到场时限 ${data.slaSeconds || '不限'} 秒 · 确认时限 ${data.ackTimeoutSeconds || '不限'} 秒`}
    >
      <div className="space-y-3 p-4">
        {best ? (
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] text-muted-foreground">
                已自动通知最近在岗保安
              </p>
              <p className="mt-1 text-[15px] font-medium">{best.name}</p>
            </div>
            <div className="text-right">
              <p className="text-[12px] tnum">{best.distanceM} 米</p>
              <p
                className={cn(
                  'text-[11px] tnum',
                  best.withinSla ? 'text-status-l1' : 'text-status-l3',
                )}
              >
                预计 {Math.round(best.etaSeconds)} 秒到场
              </p>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">该校区暂无上报位置的保安。</p>
        )}

        {data.guards.length > 1 ? (
          <div className="space-y-1.5 border-t border-border/60 pt-2.5">
            <p className="text-[10px] text-muted-foreground">其他在岗保安</p>
            {data.guards.slice(1, 3).map((guard) => (
              <div
                key={guard.guardId}
                className="flex items-center justify-between text-[11px]"
              >
                <span
                  className={cn(
                    'flex items-center gap-1.5',
                    guard.withinSla ? 'text-foreground' : 'text-status-l3',
                  )}
                >
                  <Clock className="size-3" />
                  {guard.name}
                </span>
                <span className="tnum text-muted-foreground">
                  {guard.distanceM} 米 · {Math.round(guard.etaSeconds)} 秒
                  {guard.withinSla ? '' : ' · 超时'}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {typeof data.ageSeconds === 'number' ? (
          <p className="text-[11px] text-muted-foreground tnum">
            {data.acknowledged ? '已确认处置' : `已等待 ${Math.round(data.ageSeconds)} 秒`}
          </p>
        ) : null}

        {data.escalate ? (
          <div className="rounded-sm border border-status-l3/40 bg-status-l3/[0.08] p-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-status-l3">
              <AlertTriangle className="size-3.5" />
              {data.allTooFar ? '所有在岗保安均赶不到，已升级' : '保安无法按时到场，已升级'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {data.reasons.join('；')}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              上报对象：{data.reportTo.join('、')}
            </p>
            {numbers.length ? (
              <p className="mt-1 text-[11px] text-status-l3 tnum">
                准备拨打：{numbers.join('、')}
              </p>
            ) : null}
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-[11px] text-status-l1">
            <Clock className="size-3.5" />
            保安可在时限内到场，已通知其前往处置
          </p>
        )}
      </div>
    </Panel>
  );
};

export const ContactsPanel: React.FC<{ event: SecurityEvent }> = ({ event }) => {
  const list = event.contacts ?? [];
  if (!list.length) return null;

  return (
    <Panel
      title="联动号码"
      subtitle={
        list.length > 1
          ? `${list.length} 个号码同时上报，本次险情涉及多种类型`
          : '按事件类型匹配的报警号码'
      }
    >
      <div className="space-y-1.5 p-4">
        {list.map((contact) => (
          <div
            key={contact.number}
            className="flex items-center justify-between text-[11px]"
          >
            <span className="flex items-center gap-1.5">
              <Phone className="size-3 text-primary" />
              {contact.service}
            </span>
            <span className="tnum">
              {contact.number}
              {contact.simulated ? (
                <span className="ml-1 text-[10px] text-muted-foreground">模拟</span>
              ) : null}
            </span>
          </div>
        ))}
        <p className="border-t border-border/60 pt-2 text-[10px] leading-relaxed text-muted-foreground">
          演示环境不自动拨号；同一次事件涉及多种险情时，号码会合并到同一张工单。
        </p>
      </div>
    </Panel>
  );
};
