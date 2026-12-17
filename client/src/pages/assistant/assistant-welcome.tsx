import React from 'react';
import { Sparkles } from 'lucide-react';

import { SuggestedTaskCards } from './suggested-tasks';

interface AssistantWelcomeProps {
  onPick: (question: string) => void;
  disabled: boolean;
  planCount: number;
}

export const AssistantWelcome: React.FC<AssistantWelcomeProps> = ({
  onPick,
  disabled,
  planCount,
}) => (
  <div className="rise mx-auto flex max-w-[600px] flex-col items-center gap-4 py-8 text-center">
    <span className="flex size-11 items-center justify-center rounded-md border border-primary/40 bg-primary/10 text-primary">
      <Sparkles className="size-5" />
    </span>
    <div className="space-y-1.5">
      <h2 className="font-display text-[18px] font-semibold">值班长助手已就绪</h2>
      <p className="text-[12px] leading-relaxed text-muted-foreground">
        基于当前事件数据与 {planCount} 条疏散预案作答：结论先行、给出可执行处置步骤，并标注事件编号（EV-）与预案编号（PL-）。
        在上方选择关联事件后提问，回答下方会列出本次引用的来源。
      </p>
    </div>
    <SuggestedTaskCards onPick={onPick} disabled={disabled} />
  </div>
);
