import React, { useEffect, useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/app-store';

interface InspectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultLocation?: string;
}

const InspectionDialog: React.FC<InspectionDialogProps> = ({
  open,
  onOpenChange,
  defaultLocation = '',
}) => {
  const { state, patrolMembers, createInspectionTask } = useAppStore();
  const candidates = patrolMembers.filter(
    (member) =>
      member.online &&
      (state.activeCampusId === 'all' || member.campusId === state.activeCampusId),
  );
  const [patrolId, setPatrolId] = useState<string>('');
  const [location, setLocation] = useState<string>(defaultLocation);
  const [title, setTitle] = useState<string>('');
  const [error, setError] = useState<string>('');

  useEffect(() => {
    if (open) {
      setLocation(defaultLocation);
      setTitle(defaultLocation ? `${defaultLocation} 高风险时段加巡` : '');
      setPatrolId(candidates[0]?.id ?? '');
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultLocation]);

  const handleSubmit = (): void => {
    const member = candidates.find((item) => item.id === patrolId);
    if (!member) {
      setError('请选择在线巡检保安');
      return;
    }
    if (!location.trim()) {
      setError('请填写巡检地点');
      return;
    }
    const taskId = createInspectionTask({
      campusId: member.campusId,
      patrolId: member.id,
      title: title.trim() || `${location.trim()} 巡检`,
      location: location.trim(),
    });
    toast.success(`${taskId} 已下发`, {
      description: `${member.name} 将在移动端收到巡检任务`,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>新建巡检任务</DialogTitle>
          <DialogDescription>任务会同步出现在巡检移动端，状态与本页共享。</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">巡检保安</Label>
            {candidates.length > 0 ? (
              <Select value={patrolId} onValueChange={setPatrolId}>
                <SelectTrigger aria-label="选择巡检保安">
                  <SelectValue placeholder="选择巡检保安" />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name} · {member.zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                当前校区无在线巡检保安，请先确认班组接岗情况。
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">巡检地点</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] text-muted-foreground">任务说明</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          {error ? <p className="text-[11px] text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button onClick={handleSubmit} disabled={candidates.length === 0}>
            下发任务
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InspectionDialog;
