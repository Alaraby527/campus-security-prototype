import React, { useMemo, useState } from 'react';
import { Check, FileText, Megaphone, Send, ShieldOff } from 'lucide-react';
import { toast } from 'sonner';

import { StatusBadge } from '@/components/security/badges';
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
import type { EventStatus, PatrolMember, SecurityEvent } from '@/store/types';

import { FalseAlarmDialog } from './false-alarm-dialog';

const STATUS_HINT: Record<EventStatus, string> = {
  pending: '等待值班员确认，超时未签收将升级通知安全负责人',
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
    patrolMembers,
    confirmEvent,
    broadcastEvent,
    dispatchEvent,
    transferToField,
    markFalseAlarm,
    clearEvent,
    generateEventReport,
  } = useAppStore();
  const [pickedPatrol, setPickedPatrol] = useState<string>('');
  const [falseAlarmOpen, setFalseAlarmOpen] = useState<boolean>(false);

  const candidates = useMemo<PatrolMember[]>(
    () =>
      patrolMembers.filter(
        (member) => member.campusId === event.campusId && member.online,
      ),
    [patrolMembers, event.campusId],
  );
  const patrolValue = pickedPatrol || candidates[0]?.id || '';

  const awaitingConfirm = event.status === 'pending' || event.status === 'observing';
  const inDisposal = event.status === 'dispatched';
  const isCleared = event.status === 'cleared';
  const isClosed = event.status === 'closed';
  const isFalseAlarm = event.status === 'false_alarm';
  const reportDisabled = isClosed || isFalseAlarm;

  const handleConfirm = () => {
    confirmEvent(event.id);
    toast.success('已确认事件', { description: '事件已进入处置流程' });
  };

  const handleTransfer = () => {
    transferToField(event.id);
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

  return (
    <Panel title="处置操作" subtitle="与告警中心一致的处置链路">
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

        {awaitingConfirm ? (
          <div className="space-y-2">
            <Button className="w-full" onClick={handleConfirm}>
              <Check className="size-4" />
              确认事件
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={() => setFalseAlarmOpen(true)}>
                <ShieldOff className="size-4" />
                误报
              </Button>
              <Button variant="outline" onClick={handleTransfer}>
                <Send className="size-4" />
                转现场
              </Button>
            </div>
          </div>
        ) : null}

        {inDisposal ? (
          <div className="space-y-2">
            <Button variant="secondary" className="w-full" onClick={handleBroadcast}>
              <Megaphone className="size-4" />
              {event.broadcastSent ? '再次一键广播' : '一键广播'}
            </Button>

            <div className="rounded-md border border-border p-2.5">
              <Label className="text-[11px] text-muted-foreground">
                派单至同校区在线保安
              </Label>
              {candidates.length > 0 ? (
                <div className="mt-2 flex items-center gap-2">
                  <Select value={patrolValue} onValueChange={setPickedPatrol}>
                    <SelectTrigger
                      className="h-9 min-w-0 flex-1 text-xs"
                      aria-label="选择巡检保安"
                    >
                      <SelectValue placeholder="选择巡检保安" />
                    </SelectTrigger>
                    <SelectContent>
                      {candidates.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name} · {member.zone}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button size="sm" onClick={handleDispatch}>
                    派单
                  </Button>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  当前校区无在线巡检保安，请确认班组接岗情况。
                </p>
              )}
            </div>

            <Button variant="outline" className="w-full" onClick={handleClear}>
              消警
            </Button>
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

        <div className="border-t border-border/60 pt-3">
          <Button className="w-full" onClick={handleReport} disabled={reportDisabled}>
            <FileText className="size-4" />
            生成事件报告
          </Button>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
            {isClosed
              ? '事件已闭环，报告已生成归档，无法重复生成。'
              : isFalseAlarm
                ? '误报事件不生成事件报告。'
                : `生成后写入安全报告列表，事件状态置为已闭环。当前共 ${
                    state.reports.length
                  } 份报告。`}
          </p>
          {event.reportGenerated ? (
            <p className="mt-1 text-[10px] text-status-closed">
              报告已生成 · 事件已闭环
            </p>
          ) : null}
        </div>
      </div>

      <FalseAlarmDialog
        open={falseAlarmOpen}
        onOpenChange={setFalseAlarmOpen}
        tags={state.falseAlarmTags}
        onConfirm={handleFalseAlarm}
      />
    </Panel>
  );
};
