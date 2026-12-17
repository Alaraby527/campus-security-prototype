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
          <SheetTitle className="text-[17px]">做完了，确认一下</SheetTitle>
          <SheetDescription className="text-[14px] leading-relaxed">
            {task ? `${task.title}（${task.location}）` : ''}
            <br />
            提交后这条任务就算完成了，值班室那边会同步看到。
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-1.5">
          <Label htmlFor="task-complete-note" className="text-[14px] text-muted-foreground">
            现场情况（可不改）
          </Label>
          <Textarea
            id="task-complete-note"
            rows={3}
            value={note}
            placeholder={DEFAULT_COMPLETE_NOTE}
            onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
              setNote(event.target.value)
            }
            className="text-[15px]"
          />
          <p className="text-[13px] text-muted-foreground/80">
            不写也可以，默认填「{DEFAULT_COMPLETE_NOTE}」。
          </p>
        </div>

        <SheetFooter className="flex-row justify-end gap-2 p-0">
          <Button variant="ghost" className="h-11 text-[15px]" onClick={() => onOpenChange(false)}>
            再等等
          </Button>
          <Button className="h-11 text-[16px]" onClick={handleSubmit}>
            <CheckCircle2 />
            确认做完了
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};
