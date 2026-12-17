import React, { useState } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAppStore } from '@/store/app-store';

export const DangerZone: React.FC = () => {
  const { resetDemo } = useAppStore();
  const [open, setOpen] = useState<boolean>(false);

  const handleConfirm = () => {
    resetDemo();
    setOpen(false);
    toast.success('演示数据已重置', {
      description: '已恢复初始 16 条事件、设备工单与阈值配置。',
    });
  };

  return (
    <section className="rounded-lg border border-destructive/30 bg-destructive/[0.05] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-destructive/35 bg-destructive/10 text-destructive">
            <TriangleAlert className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[13px] font-medium">危险区</h2>
            <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-muted-foreground">
              重置会清空当前浏览器保存的所有操作记录（包含告警处置、工单、阈值与通知设置），恢复到初始演示数据。
            </p>
          </div>
        </div>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setOpen(true)}
        >
          <RotateCcw className="size-3.5" />
          重置演示数据
        </Button>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-[18px]">重置演示数据？</DialogTitle>
            <DialogDescription className="text-[12px] leading-relaxed">
              将恢复到初始 16 条事件、初始设备工单状态与默认阈值配置，本地已保存的处置记录会全部丢失，操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button variant="destructive" onClick={handleConfirm}>
              确认重置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};
