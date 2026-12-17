import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import type { PatrolTask } from '@/store/types';

export const DEFAULT_COMPLETE_NOTE = '现场确认无异常，已处置完毕';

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
        className="mx-auto w-full max-w-md rounded-t-[16px] border-border bg-card px-4 pb-5 pt-4"
      >
        <SheetHeader className="px-0">
          <SheetTitle className="text-[15px]">处置完成确认</SheetTitle>
          <SheetDescription className="text-[11px] leading-relaxed">
            {task ? `${task.id} · ${task.title}` : ''}
            提交后任务归档；告警处置任务会同步写入事件处置完成与消警节点，日常巡检任务仅归档。
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-1.5">
          <Label htmlFor="task-complete-note" className="text-[11px] text-muted-foreground">
            处置说明（可选）
          </Label>
          <Textarea
            id="task-complete-note"
            rows={3}
            value={note}
            placeholder={DEFAULT_COMPLETE_NOTE}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
              setNote(event.target.value)
            }
            className="text-[12px]"
          />
          <p className="text-[10px] text-muted-foreground/80">
            留空将使用默认说明「{DEFAULT_COMPLETE_NOTE}」。
          </p>
        </div>

        <SheetFooter className="flex-row justify-end gap-2 p-0">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button size="sm" onClick={handleSubmit}>
            <CheckCircle2 />
            提交完成
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
