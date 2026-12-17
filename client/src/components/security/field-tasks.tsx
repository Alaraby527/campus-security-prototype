import React from 'react';

import { Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import {
  TASK_STATUS_ACCENT,
  TASK_STATUS_LABELS,
  TASK_STATUS_STYLES,
} from '@/store/labels';

const clockOf = (value?: string): string => {
  if (!value) return '--:--';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** PC 端查看事件关联的现场任务：人、状态、照片、语音、说明。 */
export const FieldTasks: React.FC<{ eventId: string }> = ({ eventId }) => {
  const { state, patrolMembers } = useAppStore();
  const tasks = state.tasks.filter((task) => task.eventId === eventId);

  return (
    <Panel
      title="现场任务"
      subtitle="与巡检移动端实时同步"
      extra={
        <span className="text-[11px] text-muted-foreground tnum">{tasks.length} 条</span>
      }
      bodyClassName="p-3"
    >
      {tasks.length === 0 ? (
        <p className="px-1 py-2 text-[12px] text-muted-foreground">
          尚未派单。确认事件后选择保安派单，现场回传会显示在这里。
        </p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => {
            const member = patrolMembers.find((item) => item.id === task.patrolId);
            return (
              <li
                key={task.id}
                className={cn(
                  'rounded-md border border-l-4 border-border bg-muted/25 px-3 py-2 text-[12px]',
                  TASK_STATUS_ACCENT[task.status],
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">{member?.name ?? task.patrolId}</span>
                  <span
                    className={cn(
                      'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                      TASK_STATUS_STYLES[task.status],
                    )}
                  >
                    {TASK_STATUS_LABELS[task.status]}
                  </span>
                  <span className="ml-auto text-[11px] text-muted-foreground tnum">
                    {task.id}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground tnum">
                  派单 {clockOf(task.createdAt)} · 开始处理 {clockOf(task.acceptAt)} · 到场{' '}
                  {clockOf(task.arriveAt)} · 完成 {clockOf(task.doneAt)} · 照片 {task.photos}{' '}
                  张
                </p>
                {task.voiceNote ? (
                  <p className="mt-1 text-[11px]">语音回传：{task.voiceNote}</p>
                ) : null}
                {task.note ? <p className="mt-1 text-[11px]">处置说明：{task.note}</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
};
