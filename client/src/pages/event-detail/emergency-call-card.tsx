import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, PhoneCall, RotateCcw, ShieldAlert, Timer, XCircle } from 'lucide-react';

import { Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import type { EventType, SecurityEvent } from '@/store/types';

interface AutoCallRule {
  number: '110' | '119' | '120' | '122';
  label: string;
  condition: string;
}

const AUTO_CALL_RULES: Partial<Record<EventType, AutoCallRule>> = {
  fire: {
    number: '119',
    label: '消防救援',
    condition: '明火持续 > 10 秒，或烟感 / 温感 / 画面双重及以上确认',
  },
  smoke: {
    number: '119',
    label: '消防救援',
    condition: '烟雾双重确认且现场无法扑灭；人员被困同步 120',
  },
  conflict: {
    number: '110',
    label: '公安报警',
    condition: '持械 / 多人打斗 / 人员倒地 / 踩踏风险，现场 30 秒无法控制',
  },
  crowd: {
    number: '110',
    label: '公安报警',
    condition: '踩踏风险 / 冲撞岗亭，现场 30 秒无法控制或 60 秒无人确认',
  },
  health_risk: {
    number: '120',
    label: '医疗急救',
    condition: '倒地 / 长时间静止 / 无应答，60 秒无人确认或现场无法唤醒',
  },
  fall: {
    number: '120',
    label: '医疗急救',
    condition: '人员倒地 / 受伤，60 秒无人确认或现场无法唤醒',
  },
  vehicle_intrusion: {
    number: '110',
    label: '公安报警',
    condition: '车辆闯入 / 冲撞岗亭；伤人加 120，起火加 119',
  },
  vehicle_speed: {
    number: '110',
    label: '公安报警',
    condition: '冲撞岗亭 / 现场无法拦截；伤人加 120',
  },
};

interface AutoCallRecord {
  anchor?: string;
  cancelledAt?: string;
  reason?: string;
  connectedAt?: string;
}

interface EmergencyCallCardProps {
  event: SecurityEvent;
  canCancel: boolean;
}

const STORAGE_PREFIX = 'campus-security:auto-call:';
const PRE_DIAL_MS = 60_000;
const CANCEL_WINDOW_MS = 10_000;
const TOTAL_MS = PRE_DIAL_MS + CANCEL_WINDOW_MS;
const CANCEL_REASONS = ['误报', '现场已控制', '已人工拨打'];

const pad = (value: number) => String(Math.max(0, value)).padStart(2, '0');
const formatClock = (iso?: string) => {
  if (!iso) return '--:--:--';
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

const readRecord = (eventId: string): AutoCallRecord => {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${eventId}`);
    return raw ? (JSON.parse(raw) as AutoCallRecord) : {};
  } catch {
    return {};
  }
};

export const EmergencyCallCard: React.FC<EmergencyCallCardProps> = ({
  event,
  canCancel,
}) => {
  const now = useNow(1000);
  const rule = AUTO_CALL_RULES[event.type];
  const isActive =
    event.status === 'pending' ||
    event.status === 'observing' ||
    event.status === 'dispatched';
  const [record, setRecord] = useState<AutoCallRecord>(() => readRecord(event.id));
  const [cancelOpen, setCancelOpen] = useState(false);
  const autoRecordedRef = useRef(false);

  useEffect(() => {
    setRecord(readRecord(event.id));
    setCancelOpen(false);
    autoRecordedRef.current = false;
  }, [event.id]);

  const persist = (next: AutoCallRecord) => {
    setRecord(next);
    try {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${event.id}`,
        JSON.stringify(next),
      );
    } catch {
      // demo 记录写不进去时仍保留内存态
    }
  };

  const anchorMs = useMemo(() => {
    const value = record.anchor || event.createdAt;
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : now;
  }, [event.createdAt, record.anchor, now]);

  const elapsed = Math.max(0, now - anchorMs);
  const isCancelled = Boolean(record.cancelledAt);
  const isConnected = !isCancelled && elapsed >= TOTAL_MS;
  const isDialing = !isCancelled && elapsed >= PRE_DIAL_MS && elapsed < TOTAL_MS;

  // 到达接通节点时写入时间，模拟全程留痕
  useEffect(() => {
    if (isConnected && !record.connectedAt && !autoRecordedRef.current) {
      autoRecordedRef.current = true;
      persist({
        ...record,
        anchor: record.anchor || event.createdAt,
        connectedAt: new Date(anchorMs + TOTAL_MS).toISOString(),
      });
    }
  }, [anchorMs, event.createdAt, isConnected, record]);

  if (!rule || !isActive) return null;

  const countdownToPreDial = Math.max(
    0,
    Math.ceil((PRE_DIAL_MS - elapsed) / 1000),
  );
  const cancelLeft = Math.max(
    0,
    Math.ceil((TOTAL_MS - elapsed) / 1000),
  );
  const connectedAt = record.connectedAt || new Date(anchorMs + TOTAL_MS).toISOString();
  const progress = Math.min(100, Math.round((elapsed / TOTAL_MS) * 100));

  const handleCancel = (reason: string) => {
    persist({
      ...record,
      anchor: record.anchor || event.createdAt,
      cancelledAt: new Date().toISOString(),
      reason,
    });
    setCancelOpen(false);
  };

  const handleReplay = () => {
    autoRecordedRef.current = false;
    persist({ anchor: new Date().toISOString() });
    setCancelOpen(false);
  };

  return (
    <Panel
      title="应急联络倒计时"
      subtitle="30 秒响应 · 60 秒定性 · 3 分钟控场"
      className={cn(
        'border-status-l3/35',
        isConnected && 'border-status-l3/70',
      )}
      extra={
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-[10px]',
            isCancelled
              ? 'border-border bg-muted text-muted-foreground'
              : 'border-status-l3/50 bg-status-l3/10 text-status-l3',
          )}
        >
          <PhoneCall className="size-3" />
          自动预拨 {rule.number}
        </span>
      }
    >
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[12px] font-medium">{rule.label} · {rule.number}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
              触发硬条件：{rule.condition}
            </p>
          </div>
          <span className="shrink-0 rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground tnum">
            T+{Math.floor(elapsed / 1000)}s
          </span>
        </div>

        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              isCancelled
                ? 'bg-muted-foreground/40'
                : isConnected
                  ? 'bg-status-l3'
                  : isDialing
                    ? 'animate-pulse bg-status-l3'
                    : 'bg-status-pending',
            )}
            style={{ width: `${isCancelled ? 100 : progress}%` }}
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center">
          {[
            { label: '响应', value: '30s', active: elapsed < 30_000 },
            { label: '定性', value: '60s', active: elapsed >= 30_000 && elapsed < PRE_DIAL_MS },
            { label: '预拨', value: '60s+', active: elapsed >= PRE_DIAL_MS },
          ].map((stage) => (
            <div
              key={stage.label}
              className={cn(
                'rounded-md border px-1.5 py-1.5',
                stage.active && !isCancelled
                  ? 'border-status-l3/45 bg-status-l3/10 text-status-l3'
                  : 'border-border bg-muted/30 text-muted-foreground',
              )}
            >
              <p className="text-[10px]">{stage.label}</p>
              <p className="text-[12px] font-medium tnum">{stage.value}</p>
            </div>
          ))}
        </div>

        {isCancelled ? (
          <div className="rounded-md border border-border bg-muted/35 p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-medium">
              <XCircle className="size-4 text-muted-foreground" />
              已取消自动接通 {rule.number}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              取消原因：{record.reason || '未填写'} · 记录时间 {formatClock(record.cancelledAt)}
              <br />
              取消记录与事件证据已留痕；原型不会真实外呼。
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 w-full"
              onClick={handleReplay}
            >
              <RotateCcw className="size-3.5" />
              重新演示 60 秒倒计时
            </Button>
          </div>
        ) : isConnected ? (
          <div className="rounded-md border border-status-l3/45 bg-status-l3/[0.08] p-3">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-status-l3">
              <CheckCircle2 className="size-4" />
              已接通 {rule.number}（{rule.label}）
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              拨打时间 {formatClock(connectedAt)} · 通话录音留痕
              <br />
              已同步学校安全负责人、区域安全负责人与校长 / 分管领导；原型仅演示接通状态，不接真实电话网关。
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2 w-full"
              onClick={handleReplay}
            >
              <RotateCcw className="size-3.5" />
              重新演示 60 秒倒计时
            </Button>
          </div>
        ) : isDialing ? (
          <div className="rounded-md border border-status-l3/55 bg-status-l3/[0.09] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[12px] font-medium text-status-l3">
                <PhoneCall className="size-4 animate-pulse" />
                正在自动预拨 {rule.number}
              </p>
              <span className="font-display text-[22px] font-semibold leading-none text-status-l3 tnum">
                {cancelLeft}s
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              {cancelLeft} 秒内可取消；无人取消将接通 {rule.number} 并全程录音。
            </p>
            {canCancel ? (
              <Button
                variant="outline"
                size="sm"
                className="mt-2 w-full border-status-l3/40"
                onClick={() => setCancelOpen((value) => !value)}
              >
                <XCircle className="size-3.5" />
                取消自动接通
              </Button>
            ) : (
              <p className="mt-2 text-[10px] text-muted-foreground">
                当前角色只读，仅学校 / 区域安全负责人可取消。
              </p>
            )}
            {cancelOpen && canCancel ? (
              <div className="mt-2 rounded-md border border-border bg-card p-2">
                <p className="text-[11px] text-muted-foreground">选择取消原因</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {CANCEL_REASONS.map((reason) => (
                    <Button
                      key={reason}
                      size="sm"
                      variant="secondary"
                      onClick={() => handleCancel(reason)}
                    >
                      {reason}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="rounded-md border border-status-pending/40 bg-status-pending/[0.07] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-[12px] font-medium">
                <Timer className="size-4 text-status-pending" />
                {countdownToPreDial} 秒后自动预拨 {rule.number}
              </p>
              <span className="font-display text-[22px] font-semibold leading-none text-status-pending tnum">
                {pad(countdownToPreDial)}
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              T+60s 仍未确认或现场反馈无法控制 → 自动预拨 {rule.number}；预拨后 10 秒内可取消。
            </p>
          </div>
        )}

        <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted-foreground">
          <ShieldAlert className="mt-0.5 size-3 shrink-0" />
          可自行解决需同时满足：仅限校内 · 60 秒内保安应答或到场 · 3 分钟内风险指标回落。任一不满足即转外部救援。
        </p>
      </div>
    </Panel>
  );
};
