import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, PanelRightClose, Siren } from 'lucide-react';

import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { Button } from '@/components/ui/button';
import { Panel } from '@/components/security/page-header';
import { formatStamp, type Citation } from './assistant-context';
import { CitationChips } from './citations';
import { useAppStore } from '@/store/app-store';
import type { EmergencyPlan, SecurityEvent } from '@/store/types';

interface ContextPanelProps {
  event: SecurityEvent | null;
  scopePlans: EmergencyPlan[];
  allPlansCount: number;
  citations: Citation[];
  alertChars: number;
  knowledgeChars: number;
  onCollapse: () => void;
}

const SectionTitle: React.FC<{ children: React.ReactNode; extra?: React.ReactNode }> = ({
  children,
  extra,
}) => (
  <div className="flex items-center justify-between gap-2">
    <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground">
      {children}
    </h3>
    {extra}
  </div>
);

export const ContextPanel: React.FC<ContextPanelProps> = ({
  event,
  scopePlans,
  allPlansCount,
  citations,
  alertChars,
  knowledgeChars,
  onCollapse,
}) => {
  const { currentUser } = useAppStore();
  const canOpenPlans = currentUser?.role === 'safety';
  return (
  <Panel
    title="上下文"
    subtitle="随问题一并提交给助手"
    className="lg:h-[calc(100vh-15rem)] min-h-[320px]"
    bodyClassName="min-h-0 overflow-y-auto"
    extra={
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label="收起上下文面板"
        onClick={onCollapse}
      >
        <PanelRightClose className="size-3.5" />
      </Button>
    }
  >
    <div className="space-y-4 p-4">
      <div className="space-y-2">
        <SectionTitle
          extra={
            <span className="text-[10px] text-muted-foreground tnum">
              {alertChars}/2000
            </span>
          }
        >
          关联事件
        </SectionTitle>
        {event ? (
          <div className="rounded-md border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <LevelBadge level={event.level} compact />
              <StatusBadge status={event.status} />
              <TypeTag type={event.type} />
            </div>
            <p className="mt-2 text-[12px] font-medium">
              {event.buildingName} · {event.areaName}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground tnum">
              {event.id} · {formatStamp(event.createdAt)} · 置信度{' '}
              {Math.round(event.confidence * 100)}%
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              {event.triggerReason}
            </p>
            <Link
              to={`/alerts?focus=${event.id}`}
              className="mt-2 inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
            >
              <Siren className="size-3" />
              查看事件详情
            </Link>
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border p-3">
            <p className="text-[11px] text-muted-foreground">
              未关联事件，助手将基于近 5 条事件与预案知识库作答。
            </p>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <SectionTitle>引用来源</SectionTitle>
        {citations.length > 0 ? (
          <CitationChips citations={citations} />
        ) : (
          <p className="text-[11px] text-muted-foreground">
            发起提问后展示本次回答引用的编号。
          </p>
        )}
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        <SectionTitle
          extra={
            <span className="text-[10px] text-muted-foreground tnum">
              {knowledgeChars}/2000
            </span>
          }
        >
          预案知识库 · {allPlansCount} 条
        </SectionTitle>
        <ul className="space-y-1.5">
          {scopePlans.map((plan) => {
            const body = (
              <>
                <BookOpen className="mt-0.5 size-3 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-[11px]">{plan.title}</span>
                  <span className="mt-0.5 block text-[10px] text-muted-foreground tnum">
                    {plan.id} · {plan.buildingName}
                  </span>
                </span>
              </>
            );
            const cls =
              'flex items-start gap-2 rounded-sm border border-border/70 bg-muted/20 px-2 py-1.5';
            return (
              <li key={plan.id}>
                {canOpenPlans ? (
                  <Link
                    to="/prevention?tab=plans"
                    className={`${cls} transition-colors hover:border-primary/40 hover:bg-primary/[0.06]`}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className={cls}>{body}</div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-[10px] leading-relaxed text-muted-foreground/80">
          摘要按校区 / 楼栋 / 类型拼接疏散路线、集合点、广播词与处置步骤，单次提交不超过 2000 字符。
        </p>
      </div>
    </div>
  </Panel>
  );
};
