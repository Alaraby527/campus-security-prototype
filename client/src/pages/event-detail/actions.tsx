import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Database, FileText, Megaphone, Send, ShieldOff, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { StatusBadge } from '@/components/security/badges';
import { ConfirmAction } from '@/components/security/confirm-action';
import { Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/app-store';
import { canAccess } from '@/lib/role-access';
import { availableActions } from '@/store/disposal-rules';
import type { EventStatus, PatrolMember, SecurityEvent } from '@/store/types';

import { FalseAlarmDialog } from './false-alarm-dialog';

const STATUS_HINT: Record<EventStatus, string> = {
  pending: '等待学校安全负责人确认，超时未签收将升级通知区域安全负责人',
  observing: '观察中：持续采集证据，暂不打扰现场',
  dispatched: '处置中：已广播或已派单，等待现场人员回传',
  cleared: '已消警：现场处置完成，可生成事件报告完成闭环',
  closed: '已闭环：事件报告已生成并归档',
  false_alarm: '已标记误报：不进入处置与闭环流程',
};

interface ActionsPanelProps {
  event: SecurityEvent;
}

export const ActionsPanel: React.FC<ActionsPanelProps> = ({ event }) => {
  const {
    state,
    currentUser,
    patrolMembers,
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    transferToField,
    markFalseAlarm,
    clearEvent,
    generateEventReport,
    escalateEvent,
    addReviewSample,
  } = useAppStore();
  const [pickedPatrol, setPickedPatrol] = useState<string>('');
  const [falseAlarmOpen, setFalseAlarmOpen] = useState<boolean>(false);
  const [clearOpen, setClearOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  const candidates = useMemo<PatrolMember[]>(
    () =>
      patrolMembers.filter(
        (member) => member.campusId === event.campusId && member.online,
      ),
    [patrolMembers, event.campusId],
  );
  const patrolValue = pickedPatrol || candidates[0]?.id || '';

  const actions = availableActions(event);
  const isCleared = event.status === 'cleared';
  const isClosed = event.status === 'closed';
  const isFalseAlarm = event.status === 'false_alarm';
  const isActive =
    event.status === 'pending' ||
    event.status === 'observing' ||
    event.status === 'dispatched';

  const handleConfirm = () => {
    confirmEvent(event.id);
    toast.success('已确认事件', { description: '事件已进入处置流程' });
  };

  const handleTransfer = () => {
    transferToField(event.id, patrolValue || undefined);
    toast.success('已转现场核查', { description: '已生成高优先级现场任务' });
  };

  const handleFalseAlarm = (reason: string) => {
    markFalseAlarm(event.id, reason);
    toast.success('已标记为误报', { description: `误报原因：${reason}` });
  };

  const handleBroadcast = () => {
    broadcastEvent(event.id);
    toast.success('已下发预置广播', { description: '对应楼栋广播已播报' });
  };

  const handleDispatch = () => {
    const member = candidates.find((item) => item.id === patrolValue);
    if (!member) {
      toast.error('当前校区暂无在线保安，无法派单');
      return;
    }
    dispatchEvent(event.id, member.id);
    toast.success(`已派单至 ${member.name}`, { description: '已生成现场处置任务' });
  };

  const handleClear = () => {
    clearEvent(event.id);
    toast.success('事件已消警', { description: '关联巡检任务已同步结束' });
  };

  const handleReport = () => {
    generateEventReport(event.id);
    toast.success('事件报告已生成', { description: '事件状态已置为已闭环' });
  };

  const handleEscalate = () => {
    escalateEvent(event.id, true);
    toast.success('已升级督办', { description: '已通知区域安全负责人跟进' });
  };

  const role = currentUser?.role ?? 'safety';
  const isSafety = role === 'safety';
  // 学校安全负责人负责本校告警处置；区域安全负责人统筹督办
  const canOperate = isSafety;
  const canEscalate =
    (isSafety && state.perms.safetyEscalate) || role === 'ops';
  const alreadyEscalated = event.timeline.some(
    (node) => node.title === '升级督办',
  );
  const canViewReports = canAccess(currentUser?.role ?? 'safety', '/prevention');
  const canAskAssistant = canAccess(currentUser?.role ?? 'safety', '/assistant');
  const sampleEligible =
    event.status === 'false_alarm' ||
    event.status === 'cleared' ||
    event.status === 'closed';
  const existingSample = state.reviewSamples.find(
    (sample) => sample.eventId === event.id,
  );
  const canAddSample = (isSafety || role === 'ops') && sampleEligible;

  const handleAddSample = (): void => {
    const sample = addReviewSample(event.id);
    if (!sample) {
      toast.error('没能加入复核样本', {
        description: '当前角色无权操作，或这条事件已经不在列表里。',
      });
      return;
    }
    toast.success('已加入复核样本库', {
      description: '可在预防中心 · 复核样本里查看，并决定是否放进评测集',
    });
  };

  const sampleAction = canAddSample ? (
    existingSample ? (
      <Button asChild variant="outline" className="w-full">
        <Link to="/prevention?tab=samples">
          <Database className="size-4" />
          已在复核样本库 · 去查看
        </Link>
      </Button>
    ) : (
      <Button variant="outline" className="w-full" onClick={handleAddSample}>
        <Database className="size-4" />
        加入复核样本
      </Button>
    )
  ) : null;

  const escalationButton = canEscalate && isActive && !alreadyEscalated ? (
    <Button variant="outline" className="w-full" onClick={handleEscalate}>
      <Send className="size-4" />
      升级督办至区域安全负责人
    </Button>
  ) : null;
  if (!canOperate) {
    return (
      <Panel title="处置操作" subtitle="当前角色只读视图">
        <div className="space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <StatusBadge status={event.status} />
            {event.level === 'L3' && !isClosed ? (
              <span className="text-[10px] text-status-l3">L3 自动联动进行中</span>
            ) : null}
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {STATUS_HINT[event.status]}
          </p>
          <p className="rounded-sm border border-border bg-muted/40 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
            当前为只读视图：事件确认、派单、广播、误报、消警由学校安全负责人操作，本角色仅查看证据与时间线并可升级督办。
          </p>
          {escalationButton}
          {sampleAction}
          {event.status === 'closed' && canViewReports ? (
            <Button asChild className="w-full">
              <Link to="/prevention?tab=reports">
                <FileText className="size-4" />
                查看报告
              </Link>
            </Button>
          ) : null}
          {canAskAssistant ? (
            <Button asChild variant="outline" className="w-full">
              <Link to={`/assistant?event=${event.id}`}>
                <Sparkles className="size-4" />
                问助手
              </Link>
            </Button>
          ) : null}
        </div>
      </Panel>
    );
  }

  return (
    <Panel title="处置操作" subtitle="按当前状态可执行的下一步">
      <div className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <StatusBadge status={event.status} />
          {event.level === 'L3' && isActive ? (
            <span className="text-[10px] text-status-l3">L3 自动联动进行中</span>
          ) : null}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          {STATUS_HINT[event.status]}
        </p>

        {actions.confirm ? (
          <Button className="w-full" onClick={handleConfirm}>
            <Check className="size-4" />
            确认事件
          </Button>
        ) : null}

        {actions.broadcast ? (
          <Button variant="secondary" className="w-full" onClick={handleBroadcast}>
            <Megaphone className="size-4" />
            一键广播
          </Button>
        ) : null}

        {escalationButton}

        {actions.dispatch || actions.transfer ? (
          <div className="rounded-md border border-border p-2.5">
            <Label className="text-[11px] text-muted-foreground">
              派单 / 转现场至同校区在线保安
            </Label>
            {candidates.length > 0 ? (
              <div className="mt-2 flex items-center gap-2">
                <Select value={patrolValue} onValueChange={setPickedPatrol}>
                  <SelectTrigger
                    className="h-9 min-w-0 flex-1 text-xs"
                    aria-label="选择保安"
                  >
                    <SelectValue placeholder="选择保安" />
                  </SelectTrigger>
                  <SelectContent>
                    {candidates.map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.name} · {member.zone}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {actions.dispatch ? (
                  <Button size="sm" onClick={handleDispatch}>
                    派单
                  </Button>
                ) : null}
                <Button size="sm" variant="outline" onClick={handleTransfer}>
                  <Send className="size-4" />
                  转现场
                </Button>
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                当前校区无在线保安，请确认班组接岗情况。
              </p>
            )}
          </div>
        ) : null}

        {actions.falseAlarm || actions.clear ? (
          <div className="grid grid-cols-2 gap-2">
            {actions.falseAlarm ? (
              <Button variant="outline" onClick={() => setFalseAlarmOpen(true)}>
                <ShieldOff className="size-4" />
                误报
              </Button>
            ) : null}
            {actions.clear ? (
              <Button variant="outline" onClick={() => setClearOpen(true)}>
                消警
              </Button>
            ) : null}
          </div>
        ) : null}

        {isCleared ? (
          <p className="flex items-center gap-1.5 rounded-sm border border-border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
            <Check className="size-3.5 text-status-online" />
            已消警，关联任务已结束，可生成事件报告完成闭环。
          </p>
        ) : null}

        {isFalseAlarm ? (
          <p className="rounded-sm border border-border bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
            误报原因：{event.falseAlarmReason ?? '未记录'}
          </p>
        ) : null}

        {sampleAction}

        <div className="space-y-2 border-t border-border/60 pt-3">
          {isClosed ? (
            <Button asChild className="w-full">
              <Link to="/prevention?tab=reports">
                <FileText className="size-4" />
                查看报告
              </Link>
            </Button>
          ) : (
            <Button
              className="w-full"
              onClick={() => setReportOpen(true)}
              disabled={!actions.report}
            >
              <FileText className="size-4" />
              生成事件报告
            </Button>
          )}
          <Button asChild variant="outline" className="w-full">
            <Link to={`/assistant?event=${event.id}`}>
              <Sparkles className="size-4" />
              问助手
            </Link>
          </Button>
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {isClosed
              ? '事件已闭环，报告已归档至预防中心 · 安全报告。'
              : isFalseAlarm
                ? '误报事件不生成事件报告。'
                : actions.report
                  ? '生成后写入安全报告列表，事件状态置为已闭环。'
                  : '消警后才能生成事件报告。'}
          </p>
        </div>
      </div>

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
    </Panel>
  );
};
