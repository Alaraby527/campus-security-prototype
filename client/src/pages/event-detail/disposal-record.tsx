import React from 'react';

import { StatusBadge } from '@/components/security/badges';
import { Panel } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';
import type { SecurityEvent } from '@/store/types';

import { dateTimeOf } from './helpers';

interface DisposalRecordPanelProps {
  event: SecurityEvent;
}

export const DisposalRecordPanel: React.FC<DisposalRecordPanelProps> = ({
  event,
}) => {
  const { patrolMembers } = useAppStore();
  const assignee = patrolMembers.find((member) => member.id === event.assigneeId);

  const rows: { label: string; value: React.ReactNode }[] = [
    { label: '当前状态', value: <StatusBadge status={event.status} /> },
    { label: '现场处置人', value: assignee?.name ?? '待指派' },
    {
      label: '广播状态',
      value: event.broadcastSent ? '已下发预置广播' : '未下发',
    },
    { label: '误报原因', value: event.falseAlarmReason ?? '—' },
    {
      label: '事件报告',
      value: event.reportGenerated ? '已生成 · 事件闭环' : '未生成',
    },
    {
      label: '处置节点',
      value: (
        <span className="tnum">{event.timeline.length} 个</span>
      ),
    },
    {
      label: '最近更新',
      value: <span className="tnum">{dateTimeOf(event.updatedAt)}</span>,
    },
  ];

  return (
    <Panel title="处置记录导览" subtitle="快速定位下方时间线与任务里的关键动作">
      <dl className="divide-y divide-border/60">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
          >
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right text-foreground/90">{row.value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
};
