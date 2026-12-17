import React, { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';

interface FalseAlarmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tags: string[];
  onConfirm: (reason: string) => void;
}

export const FalseAlarmDialog: React.FC<FalseAlarmDialogProps> = ({
  open,
  onOpenChange,
  tags,
  onConfirm,
}) => {
  const [reason, setReason] = useState<string>('');

  useEffect(() => {
    if (!open) setReason('');
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-base">标记误报</DialogTitle>
          <DialogDescription>
            请选择误报原因，原因会写入事件时间线与事件列表，便于后续模型调优与复盘。
          </DialogDescription>
        </DialogHeader>

        <RadioGroup
          value={reason}
          onValueChange={setReason}
          className="grid grid-cols-2 gap-2"
          aria-label="误报原因"
        >
          {tags.map((tag) => (
            <label
              key={tag}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-[13px] transition-colors',
                reason === tag
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-muted/30 hover:border-border hover:bg-muted/60',
              )}
            >
              <RadioGroupItem value={tag} aria-label={tag} />
              {tag}
            </label>
          ))}
        </RadioGroup>

        <DialogFooter className="gap-2">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button
            size="sm"
            disabled={!reason}
            onClick={() => {
              if (!reason) return;
              onConfirm(reason);
            }}
          >
            提交误报
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
