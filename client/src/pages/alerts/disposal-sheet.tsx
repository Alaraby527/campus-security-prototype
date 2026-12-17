import React, { useMemo, useState } from 'react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  ExternalLink,
  Check,
  ClipboardList,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Timer,
  Volume2,
} from 'lucide-react';
import { toast } from 'sonner';

import { CameraScene } from '@/components/security/camera-scene';
import { EventSnapshot } from '@/components/security/event-snapshot';
import { ConfirmAction } from '@/components/security/confirm-action';
import { FieldTasks } from '@/components/security/field-tasks';
import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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
import { availableActions } from '@/store/disposal-rules';
import { ROLE_LABELS, TYPE_LABELS } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';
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
      'inline-flex items-center gap-1.5 rounded-sm border px-2 py-1 text-[11px]',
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
    <p className="text-[10px] tracking-wide text-muted-foreground">{label}</p>
    <p className="mt-0.5 truncate text-[12px] tnum">{value}</p>
  </div>
);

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
  } = useAppStore();
  const now = useNow(1000);
  const [selectedPatrolId, setSelectedPatrolId] = useState<string>('');
  const [falseAlarmOpen, setFalseAlarmOpen] = useState<boolean>(false);
  const [clearOpen, setClearOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  const canOperate = currentUser?.role === 'duty';

  const campusName =
    campuses.find((campus) => campus.id === event.campusId)?.shortName ??
    event.campusId;
  const plan = matchPlan(state.plans, event);
  const frames = keyFrames(event);
  const nearby = useMemo(
    () =>
      patrolMembers.filter(
        (member) => member.campusId === event.campusId && member.online,
      ),
    [patrolMembers, event.campusId],
  );
  const activePatrolId = selectedPatrolId || nearby[0]?.id || '';
  const selectedPatrol = nearby.find((member) => member.id === activePatrolId);

  const elapsed = elapsedSeconds(event.createdAt, now);
  const threshold = state.thresholds.escalateSeconds;
  const overdue = elapsed - threshold;
  const remaining = Math.max(0, threshold - elapsed);
  const escalateToLabel = ROLE_LABELS[state.thresholds.escalateTo];

  const actions = availableActions(event);
  const broadcastText = event.broadcastText;
  const lengthWarn = broadcastText.length > 80;

  const statusNote =
    event.status === 'cleared'
      ? '告警已解除，关联巡检任务已结束。可生成事件报告完成闭环。'
      : event.status === 'closed'
        ? '事件已闭环，事件报告已归档至运营报表。'
        : event.status === 'false_alarm'
          ? `已标记为误报${event.falseAlarmReason ? `（${event.falseAlarmReason}）` : ''}，该事件不计入真实告警统计。`
          : null;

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
      description: '事件已闭环，报告已归档至预防中心 · 安全报告',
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
              <span className="ml-auto text-[11px] text-muted-foreground tnum">
                {event.id}
              </span>
            </div>
            <SheetTitle className="font-display text-[18px] leading-tight">
              {event.buildingName} · {event.areaName}
            </SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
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
          </SheetHeader>

          <div
            ref={scrollRef}
            tabIndex={-1}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3 outline-none"
          >
            {event.status === 'pending' ? (
              overdue > 0 ? (
                <div className="flex items-start gap-2 rounded-md border border-destructive/45 bg-destructive/10 px-3 py-2 text-destructive">
                  <Timer className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium">
                      已超时未签收，已升级至 {escalateToLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] text-destructive/80 tnum">
                      已超时 {overdue} 秒 · 阈值 {threshold} 秒未确认自动升级
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-md border border-status-l2/40 bg-status-l2/10 px-3 py-2 text-status-l2">
                  <Timer className="mt-0.5 size-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium tnum">
                      距自动升级还有 {remaining} 秒
                    </p>
                    <p className="mt-0.5 text-[11px] text-status-l2/80">
                      {threshold} 秒内未签收将升级至 {escalateToLabel}
                    </p>
                  </div>
                </div>
              )
            ) : null}

            <Panel
              title="现场画面 / 关键帧"
              subtitle={event.cameraId ?? event.source}
              bodyClassName="p-3"
            >
              <div className="space-y-2">
                <EventSnapshot
                  event={event}
                  live
                  timestamp={formatClock(event.createdAt)}
                  detection={{
                    label: TYPE_LABELS[event.type],
                    tone: detectionTone(event.type),
                    confidence: event.confidence,
                  }}
                  className="h-[210px] w-full"
                />
                <div className="grid grid-cols-2 gap-2">
                  {frames.map((frame, index) => (
                    <div key={`${frame.time}-${index}`} className="relative">
                      <CameraScene
                        scene={event.scene}
                        code={event.cameraId ?? 'CAM'}
                        compact
                        className="h-[86px] w-full"
                      />
                      <span className="absolute bottom-1 left-1.5 rounded-sm bg-black/55 px-1 text-[10px] text-white/75 tnum">
                        {frame.time}
                      </span>
                      <span className="absolute bottom-1 right-1.5 max-w-[70%] truncate text-[10px] text-white/60">
                        {frame.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Panel>

            <Panel title="位置与传感器" bodyClassName="space-y-3 p-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <InfoItem label="校区" value={campusName} />
                <InfoItem label="楼栋" value={event.buildingName} />
                <InfoItem label="楼层 / 区域" value={`${event.floor} · ${event.areaName}`} />
                <InfoItem
                  label="视觉置信度"
                  value={event.confidence.toFixed(2)}
                />
              </div>
              <div className="rounded-md border border-border bg-muted/25 p-2.5">
                <p className="text-[10px] text-muted-foreground">触发原因</p>
                <p className="mt-1 text-[12px] leading-relaxed">{event.triggerReason}</p>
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

            <Panel title="VLM 复核" subtitle="多模态二次复核结论与依据" bodyClassName="space-y-2 p-4">
              {event.vlm ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] leading-relaxed">{event.vlm.conclusion}</p>
                    <span className="rounded-sm border border-primary/35 bg-primary/10 px-1.5 py-0.5 text-[10px] text-primary tnum">
                      复核置信度 {event.vlm.confidence.toFixed(2)}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {event.vlm.basis.map((basis) => (
                      <li
                        key={basis}
                        className="flex gap-2 text-[11px] leading-relaxed text-muted-foreground"
                      >
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/70" />
                        <span>{basis}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  本次未触发 VLM 复核：视觉置信度 {event.confidence.toFixed(2)} 未达复核阈值，
                  系统仅记录并持续观察画面；若置信度或风险指标继续上升，将自动发起二次复核。
                </p>
              )}
            </Panel>

            <Panel
              title="处置预案"
              subtitle={plan ? plan.title : '未匹配到该楼栋的专用预案'}
              bodyClassName="space-y-3 p-4"
            >
              {plan ? (
                <>
                  <ol className="space-y-1.5">
                    {plan.steps.map((step, index) => (
                      <li key={step} className="flex gap-2 text-[12px] leading-relaxed">
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-primary/35 bg-primary/10 text-[10px] text-primary tnum">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="rounded-md border border-border bg-muted/25 p-2.5">
                    <p className="text-[10px] text-muted-foreground">集合点</p>
                    <p className="mt-1 text-[12px] leading-relaxed">
                      {plan.assemblyPoints.join(' · ')}
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-[12px] leading-relaxed text-muted-foreground">
                  该校区 / 楼栋暂无对应类型的专项预案，请按通用疏散流程处置，并在事后由安全负责人补充预案。
                </p>
              )}
            </Panel>

            <Panel
              title="应急广播词"
              subtitle={event.broadcastSent ? '已播报' : '确认后可一键播报'}
              bodyClassName="p-4"
            >
              <div className="rounded-md border border-border bg-muted/25 p-3 text-[12px] leading-relaxed">
                {broadcastText || '暂无预置广播词，请值班员现场口播。'}
              </div>
              <p
                className={cn(
                  'mt-2 text-[10px] text-muted-foreground tnum',
                  lengthWarn && 'text-status-l2',
                )}
              >
                {broadcastText.length} / 80 字
                {lengthWarn ? ' · 超出建议字数，播报前请精简' : ''}
              </p>
            </Panel>

            <FieldTasks eventId={event.id} />

            <Panel
              title="附近巡检保安"
              subtitle="同校区在线人员"
              extra={
                <span className="text-[11px] text-muted-foreground tnum">
                  {nearby.length} 人在线
                </span>
              }
              bodyClassName="p-3"
            >
              {nearby.length === 0 ? (
                <p className="px-1 py-2 text-[12px] text-muted-foreground">
                  本校区暂无在线巡检保安，请通过电话联系值班组长。
                </p>
              ) : (
                <RadioGroup
                  value={activePatrolId}
                  onValueChange={setSelectedPatrolId}
                  className="grid gap-2 sm:grid-cols-2"
                  aria-label="选择附近巡检保安"
                >
                  {nearby.map((member) => (
                    <label
                      key={member.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 transition-colors',
                        member.id === activePatrolId
                          ? 'border-primary/50 bg-primary/[0.08]'
                          : 'border-border bg-muted/25 hover:bg-muted/50',
                      )}
                    >
                      <RadioGroupItem
                        value={member.id}
                        aria-label={`选择 ${member.name}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-[13px]">
                          {member.name}
                          <span className="text-[10px] text-status-online">在线</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                          {member.zone}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground tnum">
                        {member.phone}
                      </span>
                    </label>
                  ))}
                </RadioGroup>
              )}
            </Panel>
          </div>

          <SheetFooter className="flex flex-row flex-wrap items-center gap-2 border-t border-border bg-card px-4 py-3">
            {statusNote ? (
              <p className="w-full text-[11px] leading-relaxed text-muted-foreground">
                {statusNote}
              </p>
            ) : null}

            {canOperate ? (
              <>
            {actions.confirm ? (
              <Button size="sm" onClick={handleConfirm}>
                <Check />
                确认
              </Button>
            ) : null}
            {actions.broadcast ? (
              <Button size="sm" onClick={handleBroadcast}>
                <Volume2 />
                一键广播
              </Button>
            ) : null}
            {actions.dispatch ? (
              <Button
                variant="outline"
                size="sm"
                onClick={handleDispatch}
                disabled={!activePatrolId}
              >
                <Send />
                派单
              </Button>
            ) : null}
            {actions.transfer ? (
              <Button variant="outline" size="sm" onClick={handleTransfer}>
                <MapPin />
                转现场
              </Button>
            ) : null}
            {actions.falseAlarm ? (
              <Button variant="outline" size="sm" onClick={() => setFalseAlarmOpen(true)}>
                <Ban />
                误报
              </Button>
            ) : null}
            {actions.clear ? (
              <Button variant="destructive" size="sm" onClick={() => setClearOpen(true)}>
                <ShieldCheck />
                消警
              </Button>
            ) : null}
            {actions.report ? (
              <Button size="sm" onClick={() => setReportOpen(true)}>
                <ClipboardList />
                生成事件报告
              </Button>
            ) : null}
            {event.status === 'closed' ? (
              <Button variant="outline" size="sm" asChild>
                <Link to="/prevention?tab=reports">
                  <ClipboardList />
                  查看报告
                </Link>
              </Button>
            ) : null}
              </>
            ) : (
              <p className="w-full rounded-md border border-border bg-muted/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                <span className="block">当前为只读视图：事件确认、派单、广播、误报、消警由监控中心值班员操作。</span>
                {event.status === 'closed' ? (
                  <Link to="/prevention?tab=reports" className="mt-1 inline-flex items-center gap-1 text-primary hover:underline">
                    <ClipboardList className="size-3.5" />
                    查看事件报告
                  </Link>
                ) : null}
              </p>
            )}
            <Button variant="outline" size="sm" asChild>
              <Link to={`/assistant?event=${event.id}`}>
                <Sparkles />
                问助手
              </Link>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={onClose}
            >
              关闭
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
        title="生成事件报告并闭环？"
        description="报告将归档到预防中心 · 安全报告，事件状态置为已闭环，之后不可再处置。"
        confirmText="生成并闭环"
        onConfirm={handleReport}
      />
    </>
  );
};
