import React from 'react';
import { BookOpen, CircleHelp, FileBarChart, History } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface SuggestedTask {
  id: string;
  title: string;
  hint: string;
  question: string;
  icon: React.FC<{ className?: string }>;
}

export const SUGGESTED_TASKS: SuggestedTask[] = [
  {
    id: 'weekly-report',
    title: '生成本周安全报告',
    hint: '事件概况 · 响应时效 · 下周建议',
    question:
      '请生成本周校园安全报告：包含本周事件概况、高等级事件的响应与闭环时效、当前主要风险点，以及下周的改进建议。',
    icon: FileBarChart,
  },
  {
    id: 'l3-review',
    title: '复盘最近一次 L3 事件',
    hint: '触发原因 · 处置时间线 · 可改进点',
    question:
      '请复盘最近一次 L3 事件：说明触发原因、处置时间线是否合规，以及有哪些环节可以改进。',
    icon: History,
  },
  {
    id: 'plan-teach-b',
    title: '查询教学楼 B 栋疏散预案',
    hint: '疏散路线 · 集合点 · 广播词',
    question:
      '教学楼 B 栋的疏散预案是什么？请给出疏散路线、集合点和广播词，并列出学校安全负责人需要执行的处置步骤。',
    icon: BookOpen,
  },
  {
    id: 'why-l2',
    title: '为什么这条告警判为 L2',
    hint: '分级标准 · 升级条件',
    question:
      '为什么最近的告警被判为 L2？请说明分级判定依据，以及什么条件下会升级为 L3。',
    icon: CircleHelp,
  },
];

interface SuggestedProps {
  onPick: (question: string) => void;
  disabled: boolean;
}

export const SuggestedTaskCards: React.FC<SuggestedProps> = ({
  onPick,
  disabled,
}) => (
  <div className="grid w-full gap-2 sm:grid-cols-2">
    {SUGGESTED_TASKS.map((task) => (
      <button
        key={task.id}
        type="button"
        disabled={disabled}
        onClick={() => onPick(task.question)}
        className="group flex items-start gap-2.5 rounded-md border border-border bg-muted/20 px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/[0.06] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <task.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
        <span className="min-w-0">
          <span className="block text-[12px] font-medium">{task.title}</span>
          <span className="mt-0.5 block text-[10px] text-muted-foreground">
            {task.hint}
          </span>
        </span>
      </button>
    ))}
  </div>
);

export const SuggestedTaskChips: React.FC<SuggestedProps> = ({
  onPick,
  disabled,
}) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <span className="text-[10px] text-muted-foreground">推荐任务</span>
    {SUGGESTED_TASKS.map((task) => (
      <button
        key={task.id}
        type="button"
        disabled={disabled}
        onClick={() => onPick(task.question)}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm border border-border bg-muted/30 px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary',
          'disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <task.icon className="size-3" />
        {task.title}
      </button>
    ))}
  </div>
);
