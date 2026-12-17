import React, { useEffect, useState } from 'react';
import { Check, CircleCheck } from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { PatrolTask } from '@/store/types';

export const DEFAULT_COMPLETE_NOTE = '现场确认无异常，已处置完毕';

const QUICK_PHRASES: { label: string; note: string }[] = [
  { label: '已处置完毕', note: DEFAULT_COMPLETE_NOTE },
  { label: '已通知值班室', note: '现场已处置，并已通知值班室' },
  { label: '需要继续跟进', note: '现场已初步处理，需要继续跟进' },
];

interface CompleteSheetProps {
  task: PatrolTask | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (taskId: string, note: string) => void;
}

export const CompleteSheet: React.FC<CompleteSheetProps> = ({
  task,
  open,
  onOpenChange,
  onSubmit,
}) => {
  const [note, setNote] = useState<string>(DEFAULT_COMPLETE_NOTE);

  useEffect(() => {
    if (open) setNote(DEFAULT_COMPLETE_NOTE);
  }, [open, task?.id]);

  const handleSubmit = (): void => {
    if (!task) return;
    onSubmit(task.id, note.trim() || DEFAULT_COMPLETE_NOTE);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto w-full max-w-md gap-0 rounded-t-[28px] border-0 bg-white px-5 pb-0 pt-2.5 shadow-[0_-12px_40px_rgba(0,0,0,.18)] [&>button]:hidden"
      >
        <div className="mx-auto mb-4 h-1 w-[38px] rounded-full bg-[#D5DDE6]" />

        <div className="flex items-center gap-3 pr-6">
          <span className="flex size-[46px] shrink-0 items-center justify-center rounded-full bg-[#EAF5EF] text-[#1B8055]">
            <CircleCheck className="size-[26px]" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <SheetTitle className="text-[21px] font-bold leading-tight tracking-[-0.015em] text-[#10202F]">
              做完了，确认一下
            </SheetTitle>
            <SheetDescription className="mt-1 truncate text-[13px] text-[#55677A]">
              {task ? task.title : ''}
            </SheetDescription>
          </div>
        </div>

        <div className="mt-[18px] flex items-baseline justify-between gap-2">
          <label
            htmlFor="task-complete-note"
            className="text-[14px] font-semibold text-[#10202F]"
          >
            现场情况
          </label>
          <span className="text-[12px] text-[#8494A3]">可不改，默认已写好一句话</span>
        </div>
        <Textarea
          id="task-complete-note"
          rows={3}
          value={note}
          placeholder={DEFAULT_COMPLETE_NOTE}
          onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
            setNote(event.target.value)
          }
          className="mt-2 min-h-[92px] rounded-[16px] border-[1.5px] border-[#D7E0EA] bg-[#F6F8FB] px-3.5 py-3 text-[16px] leading-relaxed text-[#10202F] focus-visible:border-[#124A86] focus-visible:ring-0"
        />
        <div className="mt-2.5 flex flex-wrap gap-2">
          {QUICK_PHRASES.map((phrase) => {
            const active = note.trim() === phrase.note;
            return (
              <button
                key={phrase.label}
                type="button"
                onClick={() => setNote(phrase.note)}
                aria-pressed={active}
                className={cn(
                  'rounded-full border px-3 py-1.5 text-[13px] font-semibold leading-none transition-colors',
                  active
                    ? 'border-[#BFE1CE] bg-[#EAF5EF] text-[#1B8055]'
                    : 'border-[#0f1f2e24] bg-white text-[#55677A]',
                )}
              >
                {phrase.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3.5 flex items-center gap-2 rounded-[14px] border border-[#BFE1CE] bg-[#EAF5EF] px-3 py-2.5 text-[13px] font-medium text-[#1B8055]">
          <CircleCheck className="size-[17px] shrink-0" strokeWidth={2} />
          提交后，这条告警也会一起销警
        </div>

        <div className="mt-4 grid grid-cols-[1fr_1.35fr] gap-2.5">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-[52px] rounded-[16px] border border-[#0f1f2e24] bg-white text-[16px] font-semibold text-[#10202F] transition-colors active:bg-[#F4F8FC]"
          >
            再等等
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="flex h-[52px] items-center justify-center gap-1.5 rounded-[16px] bg-[#124A86] text-[16px] font-semibold text-white transition-colors active:bg-[#0B3A6B]"
          >
            <Check className="size-[18px]" strokeWidth={2.5} />
            确认做完
          </button>
        </div>

        <div className="mx-auto mb-2 mt-5 h-[5px] w-[134px] rounded-full bg-[#10202F]/90" />
      </SheetContent>
    </Sheet>
  );
};