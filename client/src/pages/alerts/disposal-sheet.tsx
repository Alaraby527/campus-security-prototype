import React, { useMemo, useState } from 'react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  BellOff,
  ExternalLink,
  Check,
  ChevronRight,
  ClipboardList,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';

import { fetchDispatch, type DispatchResult } from '@/store/api-bridge';
import { CameraScene } from '@/components/security/camera-scene';
import { EventSnapshot } from '@/components/security/event-snapshot';
import { ConfirmAction } from '@/components/security/confirm-action';
import { FieldTasks } from '@/components/security/field-tasks';
import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useNow } from '@/hooks/use-now';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { availableActions, isTimedEscalation } from '@/store/disposal-rules';
import { ROLE_LABELS, TYPE_LABELS } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';
import { EmergencyCallCard } from '@/pages/event-detail/emergency-call-card';
import { FalseAlarmDialog } from './false-alarm-dialog';
import {
  detectionTone,
  elapsedSeconds,
  formatClock,
  formatDateTime,
  keyFrames,
  matchPlan,
} from './utils';

type SensorValue = 'normal' | 'triggered' | 'offline' | 'high' | 'idle' | 'pressed';

const SENSOR_LABELS: Record<SensorValue, string> = {
  normal: '正常',
  triggered: '触发报警',
  offline: '离线',
  high: '超阈值',
  idle: '待命',
  pressed: '已按下',
};

const SENSOR_TONE: Record<SensorValue, string> = {
  normal: 'border-status-online/35 bg-status-online/10 text-status-online',
  triggered: 'border-status-l3/40 bg-status-l3/12 text-status-l3',
  high: 'border-status-l3/40 bg-status-l3/12 text-status-l3',
  pressed: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  idle: 'border-border bg-muted/60 text-muted-foreground',
  offline: 'border-border bg-muted/60 text-muted-foreground',
};

const SensorChip: React.FC<{ label: string; value: string; state: SensorValue }> = ({
  label,
  value,
  state,
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[12px]',
      SENSOR_TONE[state],
    )}
  >
    <span className="h-1.5 w-1.5 rounded-full bg-current" />
    <span className="text-muted-foreground">{label}</span>
    <span className="tnum">{value}</span>
  </span>
);

const InfoItem: React.FC<{ label: string; value: React.ReactNode }> = ({
  label,
  value,
}) => (
  <div className="min-w-0">
    <p className="text-[12px] tracking-wide text-muted-foreground">{label}</p>
    <p className="mt-0.5 truncate text-[14px] tnum">{value}</p>
  </div>
);

/** 一句话指引：用大白话告诉值班的学校安全负责人“现在该做什么”。 */
const plainGuide = (
  event: SecurityEvent,
): { tone: string; title: string; detail: string } => {
  if (event.status === 'pending') {
    if (event.level === 'L3') {
      return {
        tone: 'border-status-l3/50 bg-status-l3/10 text-status-l3',
        title: '红色 · 高危：请立即确认并派单',
        detail: '系统已自动启动声光和广播。确认后立刻派最近的保安到现场，处理完点「消警」。',
      };
    }
    if (event.level === 'L1') {
      return {
        tone: 'border-status-l1/50 bg-status-l1/10 text-status-l1',
        title: '蓝色 · 仅提示：可以先转现场看一眼',
        detail: '系统判断风险较低。可转现场核实，确认没事后标记「误报」。',
      };
    }
    return {
      tone: 'border-status-l2/50 bg-status-l2/10 text-status-l2',
      title: '黄色 · 待确认：先点「确认并处理」',
      detail: '确认后可以一键广播、派最近的保安到场；现场处理完点「消警」。',
    };
  }
  if (event.status === 'observing') {
    return {
      tone: 'border-info/40 bg-info/10 text-info',
      title: '先记下：暂时不用派人',
      detail: '风险升高时系统会再次提醒，也可以现在转现场核实。',
    };
  }
  if (event.status === 'dispatched') {
    return {
      tone: 'border-primary/40 bg-primary/10 text-primary',
      title: '处理中：按需一键广播、派单',
      detail: '现场处理完后点「消警」，再点生成事件报告，这条就处理完了。',
    };
  }
  if (event.status === 'cleared') {
    return {
      tone: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
      title: '已消警：最后点「生成事件报告」就处理完了',
      detail: '报告会自动归档到 预防中心 · 安全报告。',
    };
  }
  if (event.status === 'closed') {
    return {
      tone: 'border-border bg-muted/50 text-muted-foreground',
      title: '已处理完：报告已经存好了',
      detail: '可在 预防中心 · 安全报告 中查看这份报告。',
    };
  }
  return {
    tone: 'border-border bg-muted/50 text-muted-foreground',
    title: `已标记误报${event.falseAlarmReason ? `（${event.falseAlarmReason}）` : ''}`,
    detail: '该事件不计入真实告警统计。',
  };
};

interface DisposalSheetProps {
  event: SecurityEvent;
  onClose: () => void;
}

export const DisposalSheet: React.FC<DisposalSheetProps> = ({ event, onClose }) => {
  const {
    state,
    currentUser,
    campuses,
    patrolMembers,
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    transferToField,
    markFalseAlarm,
    clearEvent,
    generateEventReport,
    createSilence,
    findSilenceForEvent,
  } = useAppStore();
  const now = useNow(1000);
  const canOperate = currentUser?.role === 'safety';
  const [selectedPatrolId, setSelectedPatrolId] = useState<string>('');
  const [falseAlarmOpen, setFalseAlarmOpen] = useState<boolean>(false);
  const [clearOpen, setClearOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  const campusName =
    campuses.find((campus) => campus.id === event.campusId)?.shortName ??
    event.campusId;
  const plan = matchPlan(state.plans, event);
  const frames = keyFrames(event);
  const [dispatchInfo, setDispatchInfo] = useState<DispatchResult | null>(null);

  useEffect(() => {
    if (!event.external) return;
    let alive = true;
    void fetchDispatch(event.id).then((result) => {
      if (alive) setDispatchInfo(result);
    });
    return () => {
      alive = false;
    };
  }, [event.id, event.external]);

  const nearby = useMemo(
    () =>
      patrolMembers.filter(
        (member) => member.campusId === event.campusId && member.online,
      ),
    [patrolMembers, event.campusId],
  );
  const nearestByBackend = nearby.find(
    (member) => member.name === dispatchInfo?.best?.name,
  );
  const activePatrolId = selectedPatrolId || nearestByBackend?.id || nearby[0]?.id || '';
  const emergencyNumbers =
    (event.contacts ?? []).map((contact) => contact.number).join('、') || '110 / 119 / 120';
  const selectedPatrol = nearby.find((member) => member.id === activePatrolId);

  const elapsed = elapsedSeconds(event.createdAt, now);
  const threshold = state.thresholds.escalateSeconds;
  const overdue = elapsed - threshold;
  const remaining = Math.max(0, threshold - elapsed);
  const escalateToLabel = ROLE_LABELS[state.thresholds.escalateTo];
  const timed = isTimedEscalation(event);

  const actions = availableActions(event);
  const broadcastText = event.broadcastText;
  const lengthWarn = broadcastText.length > 80;
  const guide = plainGuide(event);
  const coveredBySilence = findSilenceForEvent(event);
  const triggeredSilence = event.silencedBy
    ? state.silences.find((silence) => silence.id === event.silencedBy)
    : undefined;

  const handleSilenceHere = (): void => {
    const silence = createSilence({
      campusId: event.campusId,
      buildingId: event.buildingId,
      buildingName: event.buildingName,
      areaName: event.areaName,
      type: event.type,
      durationMinutes: 30,
      reason: '现场核查中，临时静音同位置',
    });
    if (!silence) {
      toast.error('没能设置静音', {
        description: '请换学校安全负责人账号再试一次。',
      });
      return;
    }
    const until = new Date(silence.expiresAt);
    const hh = String(until.getHours()).padStart(2, '0');
    const mm = String(until.getMinutes()).padStart(2, '0');
    toast.success('已静音这个位置 30 分钟', {
      description: `到 ${hh}:${mm} 自动恢复；期间新告警只留档，不弹窗、不自动广播`,
    });
  };

  const handleConfirm = (): void => {
    confirmEvent(event.id);
    toast.success('已确认事件', {
      description: `${event.id} 已进入处置流程，可继续广播与派单`,
    });
  };

  const handleFalseAlarm = (reason: string): void => {
    markFalseAlarm(event.id, reason);
    setFalseAlarmOpen(false);
    toast.success('已标记误报', { description: `误报原因：${reason}` });
  };

  const handleTransfer = (): void => {
    transferToField(event.id, activePatrolId || undefined);
    toast.success('已转现场核查', {
      description: `高优先级任务已派发至 ${selectedPatrol?.name ?? '同校区保安'}，可在巡检移动端查看`,
    });
  };

  const handleBroadcast = (): void => {
    broadcastEvent(event.id);
    toast.success('广播已发送', {
      description: broadcastText || '预置广播词已播报',
    });
  };

  const handleDispatch = (): void => {
    if (!activePatrolId) return;
    dispatchEvent(event.id, activePatrolId);
    toast.success('已派单', {
      description: `巡检任务已派发至 ${selectedPatrol?.name ?? activePatrolId}`,
    });
  };

  const handleClear = (): void => {
    clearEvent(event.id);
    toast.success('已消警', { description: '现场处置完成，告警已解除' });
  };

  const handleReport = (): void => {
    generateEventReport(event.id);
    toast.success('已生成事件报告', {
      description: '这条已经处理完了，报告存在预防中心 · 安全报告里',
    });
  };

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [event.id]);

  return (
    <>
      <Sheet
        open
        onOpenChange={(next: boolean) => {
          if (!next) onClose();
        }}
      >
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 p-0 sm:max-w-[720px]"
          onOpenAutoFocus={(autoFocusEvent: Event) => {
            autoFocusEvent.preventDefault();
            scrollRef.current?.focus();
          }}
        >
          <SheetHeader className="gap-2 border-b border-border px-4 py-3 pr-12">
            <div className="flex flex-wrap items-center gap-2">
              <LevelBadge level={event.level} compact />
              <StatusBadge status={event.status} />
              <TypeTag type={event.type} />
              <span className="ml-auto text-[12px] text-muted-foreground tnum">
                {event.id}
              </span>
            </div>
            <SheetTitle className="font-display text-[22px] leading-tight">
              {event.buildingName} · {event.areaName}
            </SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
              <span>
                {campusName} · {event.floor} · 触发于{' '}
                {formatDateTime(event.createdAt)}
                {event.cameraId ? ` · 数据源 ${event.cameraId}` : ''}
              </span>
              <Link
                to={`/alerts/${event.id}`}
                className="inline-flex items-center gap-1 text-primary transition-colors hover:text-primary/80"
              >
                完整事件详情
                <ExternalLink className="size-3" />
              </Link>
            </SheetDescription>
            {canOperate ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 border-info/40 text-[13px] text-info hover:bg-info/10"
                  disabled={Boolean(coveredBySilence)}
                  onClick={handleSilenceHere}
                >
                  <BellOff className="size-3.5" />
                  {coveredBySilence
                    ? `本位置已静音至 ${formatClock(coveredBySilence.expiresAt)}`
                    : '同位置静音 30 分钟'}
                </Button>
                {coveredBySilence ? (
                  <span className="text-[12px] text-muted-foreground">
                    静音期间新告警只留档，不弹窗、不自动广播
                  </span>
                ) : null}
              </div>
            ) : null}
          </SheetHeader>

          <div
            ref={scrollRef}
            tabIndex={-1}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3 outline-none"
          >
            {timed && event.status === 'pending' ? (
              overdue > 0 ? (
                <div className="flex items-start gap-2 rounded-md border border-destructive/45 bg-destructive/10 px-3 py-2 text-destructive">
                  <Timer className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium">
                      已超时未签收，已升级至 {escalateToLabel}
                    </p>
                    <p className="mt-0.5 text-[12px] text-destructive/80 tnum">
                      已超时 {overdue} 秒 · 阈值 {threshold} 秒未确认自动升级
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-md border border-status-l2/40 bg-status-l2/10 px-3 py-2 text-status-l2">
                  <Timer className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium tnum">
                      距自动升级还有 {remaining} 秒
                    </p>
                    <p className="mt-0.5 text-[12px] text-status-l2/80">
                      {threshold} 秒内未签收将升级至 {escalateToLabel}
                    </p>
                  </div>
                </div>
              )
            ) : null}

            {event.silencedBy ? (
              <div className="flex items-start gap-2 rounded-md border border-info/40 bg-info/[0.08] px-3 py-2 text-info">
                <BellOff className="mt-0.5 size-4 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium">
                    这条告警在临时静音期间触发
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-info/85">
                    命中「{triggeredSilence?.reason ?? '临时静音规则'}」，已留档但没有弹窗、没有自动广播；确认真实后请照常派单处置。
                  </p>
                </div>
              </div>
            ) : null}

            {/* ① 是什么、现在该做什么 */}
            <div className={cn('rounded-lg border px-3.5 py-3', guide.tone)}>
              <p className="text-[16px] font-semibold leading-snug">{guide.title}</p>
              <p className="mt-1 text-[13px] leading-relaxed opacity-90">
                {guide.detail}
              </p>
            </div>

            <EmergencyCallCard
              event={event}
              canCancel={currentUser?.role === 'safety' || currentUser?.role === 'ops'}
            />

            <Panel
              title="现场画面"
              subtitle={event.cameraId ?? event.source}
              bodyClassName="p-3"
            >
              <EventSnapshot
                event={event}
                live
                timestamp={formatClock(event.createdAt)}
                detection={{
                  label: TYPE_LABELS[event.type],
                  tone: detectionTone(event.type),
                  confidence: event.confidence,
                }}
                className="h-[220px] w-full"
              />
              <p className="mt-2 text-[13px] leading-relaxed text-foreground/85">
                触发原因：{event.triggerReason}
              </p>
            </Panel>

            <Panel
              title="先做这几步"
              subtitle={plan ? plan.title : '未匹配到专用预案，按通用流程处置'}
              bodyClassName="space-y-3 p-4"
            >
              {plan ? (
                <>
                  <ol className="space-y-2">
                    {plan.steps.map((step, index) => (
                      <li key={step} className="flex gap-2.5 text-[14px] leading-relaxed">
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-primary/35 bg-primary/10 text-[13px] font-medium text-primary tnum">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="rounded-md border border-border bg-muted/25 p-2.5">
                    <p className="text-[12px] text-muted-foreground">集合点</p>
                    <p className="mt-1 text-[14px] leading-relaxed">
                      {plan.assemblyPoints.join(' · ')}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-[14px] leading-relaxed text-muted-foreground">
                  该校区 / 楼栋暂无对应类型的专项预案，请按通用疏散流程处置，并在事后由安全负责人补充预案。
                </p>
              )}
            </Panel>

            <Panel
              title="应急广播词"
              subtitle={event.broadcastSent ? '已播报' : '确认后可一键播报'}
              bodyClassName="p-4"
            >
              <div className="rounded-md border border-border bg-muted/25 p-3 text-[14px] leading-relaxed">
                {broadcastText || '暂无预置广播词，请学校安全负责人现场口播。'}
              </div>
              <p
                className={cn(
                  'mt-2 text-[12px] text-muted-foreground tnum',
                  lengthWarn && 'text-status-l2',
                )}
              >
                {broadcastText.length} / 80 字
                {lengthWarn ? ' · 超出建议字数，播报前请精简' : ''}
              </p>
            </Panel>

            <Panel
              title="自动派单"
              subtitle="按距离直接通知最近的在岗保安，无需手动选择"
              extra={
                <span className="text-[12px] text-muted-foreground tnum">
                  {dispatchInfo?.best
                    ? `${dispatchInfo.best.distanceM} 米 · ${Math.round(dispatchInfo.best.etaSeconds)} 秒`
                    : `${nearby.length} 人在线`}
                </span>
              }
              bodyClassName="p-3"
            >
              {nearby.length === 0 ? (
                <p className="px-1 py-2 text-[14px] text-muted-foreground">
                  本校区暂无在线保安，已升级至值班组长，并准备电话联系。
                </p>
              ) : (
                <div className="space-y-2">
                  {nearby
                    .filter((member) => member.id === activePatrolId)
                    .map((member) => (
                      <div
                        key={member.id}
                        className="flex items-center gap-2.5 rounded-md border border-primary/50 bg-primary/[0.08] px-3 py-2.5"
                      >
                        <ShieldCheck className="size-4 shrink-0 text-primary" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-[15px]">
                            {member.name}
                            <span className="text-[12px] text-status-online">已通知</span>
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">
                            {member.zone}
                          </span>
                        </span>
                        <span className="shrink-0 text-[13px] text-muted-foreground tnum">
                          {member.phone}
                        </span>
                      </div>
                    ))}
                  {nearby.length > 1 ? (
                    <details className="rounded-md border border-border/60 bg-muted/20 px-3 py-2">
                      <summary className="cursor-pointer text-[12px] text-muted-foreground">
                        其他 {nearby.length - 1} 位在线保安（备选）
                      </summary>
                      <div className="mt-2 space-y-1">
                        {nearby
                          .filter((member) => member.id !== activePatrolId)
                          .map((member) => (
                            <p
                              key={member.id}
                              className="flex justify-between text-[12px] text-muted-foreground"
                            >
                              <span>
                                {member.name} · {member.zone}
                              </span>
                              <span className="tnum">{member.phone}</span>
                            </p>
                          ))}
                      </div>
                    </details>
                  ) : null}
                  {dispatchInfo?.allTooFar ? (
                    <p className="rounded-md border border-status-l3/40 bg-status-l3/[0.08] px-3 py-2 text-[12px] leading-relaxed text-status-l3">
                      全部在岗保安均无法按时到场，已升级至校方值班领导，并准备拨打{' '}
                      {emergencyNumbers}
                    </p>
                  ) : null}
                </div>
              )}
            </Panel>

            <FieldTasks eventId={event.id} />

            {/* ③ 非关键信息收进折叠区，减少一屏的信息量 */}
            <details className="fold-panel rounded-lg border border-border bg-card">
              <summary className="flex items-center gap-2 px-4 py-3 text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                <ChevronRight className="fold-chevron size-4 shrink-0 transition-transform" />
                更多信息：位置与传感器 · AI 二次确认依据 · 关键帧
              </summary>
              <div className="space-y-3 border-t border-border p-3">
                <Panel title="位置与传感器" bodyClassName="space-y-3 p-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <InfoItem label="校区" value={campusName} />
                    <InfoItem label="楼栋" value={event.buildingName} />
                    <InfoItem
                      label="楼层 / 区域"
                      value={`${event.floor} · ${event.areaName}`}
                    />
                    <InfoItem
                      label="AI 识别可信度"
                      value={`${Math.round(event.confidence * 100)}%`}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SensorChip
                      label="烟感"
                      value={SENSOR_LABELS[event.sensors.smoke]}
                      state={event.sensors.smoke}
                    />
                    <SensorChip
                      label="温感"
                      value={
                        event.sensors.temp === 'offline'
                          ? '离线'
                          : `${event.sensors.tempValue}℃${
                              event.sensors.temp === 'high' ? ' 超阈值' : ''
                            }`
                      }
                      state={event.sensors.temp}
                    />
                    <SensorChip
                      label="手报"
                      value={SENSOR_LABELS[event.sensors.manual]}
                      state={event.sensors.manual}
                    />
                  </div>
                </Panel>

                <Panel
                  title="AI 二次确认（VLM）"
                  subtitle="多模态二次复核结论与依据"
                  bodyClassName="space-y-2 p-4"
                >
                  {event.vlm ? (
                    <>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[14px] leading-relaxed">
                          {event.vlm.conclusion}
                        </p>
                        <span className="rounded-sm border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[12px] text-primary tnum">
                          可信度 {Math.round(event.vlm.confidence * 100)}%
                        </span>
                      </div>
                      <ul className="space-y-1">
                        {event.vlm.basis.map((basis) => (
                          <li
                            key={basis}
                            className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground"
                          >
                            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/70" />
                            <span>{basis}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-[14px] leading-relaxed text-muted-foreground">
                      本次未触发 AI 二次确认：识别可信度{' '}
                      {Math.round(event.confidence * 100)}% 未达复核阈值，
                      系统仅记录并持续观察画面。
                    </p>
                  )}
                </Panel>

                <Panel title="关键帧" bodyClassName="grid grid-cols-2 gap-2 p-3">
                  {frames.map((frame, index) => (
                    <div key={`${frame.time}-${index}`} className="relative">
                      <CameraScene
                        scene={event.scene}
                        code={event.cameraId ?? 'CAM'}
                        compact
                        detection={{
                          label: TYPE_LABELS[event.type],
                          tone: detectionTone(event.type),
                        }}
                        className="h-[86px] w-full"
                      />
                      <span className="absolute bottom-1 left-1.5 rounded-sm bg-black/55 px-1 text-[11px] text-white/75 tnum">
                        {frame.time}
                      </span>
                      <span className="absolute bottom-1 right-1.5 max-w-[70%] truncate text-[11px] text-white/60">
                        {frame.label}
                      </span>
                    </div>
                  ))}
                </Panel>
              </div>
            </details>
          </div>

          <SheetFooter className="flex flex-row flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-3">
            {canOperate ? (
              <>
                {actions.confirm ? (
                  <Button className="h-11 flex-1 text-[15px]" onClick={handleConfirm}>
                    <Check />
                    确认并处理
                  </Button>
                ) : null}
                {actions.broadcast ? (
                  <Button className="h-11 flex-1 text-[15px]" onClick={handleBroadcast}>
                    <Volume2 />
                    一键广播
                  </Button>
                ) : null}
                {actions.dispatch ? (
                  <Button
                    variant="outline"
                    className="h-11 px-4 text-[14px]"
                    onClick={handleDispatch}
                    disabled={!activePatrolId}
                  >
                    <Send />
                    派单
                  </Button>
                ) : null}
                {actions.clear ? (
                  <Button
                    variant="destructive"
                    className="h-11 px-4 text-[14px]"
                    onClick={() => setClearOpen(true)}
                  >
                    <ShieldCheck />
                    消警
                  </Button>
                ) : null}
                {actions.report ? (
                  <Button
                    className="h-11 flex-1 text-[15px]"
                    onClick={() => setReportOpen(true)}
                  >
                    <ClipboardList />
                    生成事件报告
                  </Button>
                ) : null}
                {actions.transfer ? (
                  <Button
                    variant="ghost"
                    className="h-9 px-3 text-[13px]"
                    onClick={handleTransfer}
                  >
                    <MapPin />
                    转现场
                  </Button>
                ) : null}
                {actions.falseAlarm ? (
                  <Button
                    variant="ghost"
                    className="h-9 px-3 text-[13px]"
                    onClick={() => setFalseAlarmOpen(true)}
                  >
                    <Ban />
                    误报
                  </Button>
                ) : null}
                {event.status === 'closed' ? (
                  <Button variant="outline" className="h-11 px-4 text-[14px]" asChild>
                    <Link to="/prevention?tab=reports">
                      <ClipboardList />
                      查看报告
                    </Link>
                  </Button>
                ) : null}
              </>
            ) : (
              <p className="w-full rounded-md border border-border bg-muted/40 px-2.5 py-2 text-[13px] leading-relaxed text-muted-foreground">
                <span className="block">
                  当前为只读视图：事件确认、派单、广播、误报、消警由学校安全负责人操作，本角色仅查看证据与进度。
                </span>
                {event.status === 'closed' ? (
                  <Link
                    to="/prevention?tab=reports"
                    className="mt-1 inline-flex items-center gap-1 text-primary hover:underline"
                  >
                    <ClipboardList className="size-3.5" />
                    查看事件报告
                  </Link>
                ) : null}
              </p>
            )}
            <Button variant="ghost" size="sm" asChild className="ml-auto text-[13px]">
              <Link to={`/assistant?event=${event.id}`}>
                <Sparkles />
                问助手
              </Link>
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <FalseAlarmDialog
        open={falseAlarmOpen}
        onOpenChange={setFalseAlarmOpen}
        tags={state.falseAlarmTags}
        onConfirm={handleFalseAlarm}
      />
      <ConfirmAction
        open={clearOpen}
        onOpenChange={setClearOpen}
        title="确认消警？"
        description="消警后告警解除，关联现场任务将同步结束，此操作不可撤销。"
        confirmText="确认消警"
        onConfirm={handleClear}
      />
      <ConfirmAction
        open={reportOpen}
        onOpenChange={setReportOpen}
        title="生成事件报告，把这条处理完？"
        description="报告会存到预防中心 · 安全报告里，生成后这条就不能再改了。"
        confirmText="生成报告，处理完"
        onConfirm={handleReport}
      />
    </>
  );
};