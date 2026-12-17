import React, { useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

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
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = () => {
    if (!reason) {
      setError('请选择误报原因');
      return;
    }
    setError(null);
    onConfirm(reason);
    setReason('');
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>标记为误报</DialogTitle>
          <DialogDescription>
            误报原因会写入事件时间线，用于后续阈值与模型优化。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="false-alarm-reason" className="text-xs">
            误报原因
          </Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger id="false-alarm-reason" className="w-full" aria-label="选择误报原因">
              <SelectValue placeholder="选择误报原因" />
            </SelectTrigger>
            <SelectContent>
              {tags.map((tag) => (
                <SelectItem key={tag} value={tag}>
                  {tag}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {error ? (
            <p role="alert" className="text-[11px] text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={handleConfirm}>确认误报</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
