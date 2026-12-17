import React, { useEffect, useMemo, useState } from 'react';
import { BellOff } from 'lucide-react';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppStore } from '@/store/app-store';
import { TYPE_LABELS } from '@/store/labels';
import { TYPE_ORDER } from './options';

interface SilenceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultCampusId: string;
}

const DURATIONS: { value: string; label: string }[] = [
  { value: '15', label: '15 分钟' },
  { value: '30', label: '30 分钟' },
  { value: '60', label: '1 小时' },
  { value: '120', label: '2 小时' },
];

const REASONS: string[] = [
  '消防 / 疏散演练',
  '设备检修 / 施工',
  '现场核查中',
  '保洁 / 扬尘作业',
  '其他临时情况',
];

const pad = (value: number): string => String(value).padStart(2, '0');

export const SilenceDialog: React.FC<SilenceDialogProps> = ({
  open,
  onOpenChange,
  defaultCampusId,
}) => {
  const { campuses, currentUser, createSilence } = useAppStore();

  const campusOptions = useMemo(
    () =>
      currentUser?.role === 'safety'
        ? campuses.filter((campus) => campus.id === currentUser.campusId)
        : campuses,
    [campuses, currentUser],
  );

  const [campusId, setCampusId] = useState<string>('');
  const [buildingId, setBuildingId] = useState<string>('all');
  const [type, setType] = useState<string>('all');
  const [duration, setDuration] = useState<string>('30');
  const [reason, setReason] = useState<string>(REASONS[0]);

  useEffect(() => {
    if (!open) return;
    const preferred = campusOptions.some((campus) => campus.id === defaultCampusId)
      ? defaultCampusId
      : campusOptions[0]?.id ?? '';
    setCampusId(preferred);
    setBuildingId('all');
    setType('all');
    setDuration('30');
    setReason(REASONS[0]);
  }, [open, campusOptions, defaultCampusId]);

  const campus = campusOptions.find((item) => item.id === campusId);
  const building = campus?.buildings.find((item) => item.id === buildingId);

  const submit = (): void => {
    if (!campus) return;
    const silence = createSilence({
      campusId: campus.id,
      buildingId: buildingId === 'all' ? undefined : buildingId,
      buildingName: building?.name,
      type: type === 'all' ? undefined : (type as (typeof TYPE_ORDER)[number]),
      durationMinutes: Number(duration),
      reason,
    });
    if (!silence) {
      toast.error('没有设置成功', {
        description: '当前角色不能在该校区设置临时静音，请换学校安全负责人或区域安全负责人账号。',
      });
      return;
    }
    const until = new Date(silence.expiresAt);
    toast.success('已开始临时静音', {
      description: `到 ${pad(until.getHours())}:${pad(until.getMinutes())} 自动恢复；期间同范围新告警只留档，不弹窗、不自动广播`,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-[20px]">
            <BellOff className="size-5 text-info" />
            临时静音一段时间
          </DialogTitle>
          <DialogDescription className="text-[14px] leading-relaxed">
            演练、检修或者正在现场核查时，先把这一片的新告警收住，免得反复打断值班。
            静音期间告警仍会记下来，只是不弹窗、不自动拉响广播。
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[14px] text-muted-foreground" htmlFor="silence-campus">
                静音哪个校区
              </label>
              <Select
                value={campusId}
                onValueChange={(value: string) => {
                  setCampusId(value);
                  setBuildingId('all');
                }}
              >
                <SelectTrigger id="silence-campus" className="h-11 w-full text-[15px]">
                  <SelectValue placeholder="选择校区" />
                </SelectTrigger>
                <SelectContent>
                  {campusOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.shortName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[14px] text-muted-foreground" htmlFor="silence-building">
                哪栋楼
              </label>
              <Select value={buildingId} onValueChange={setBuildingId}>
                <SelectTrigger id="silence-building" className="h-11 w-full text-[15px]">
                  <SelectValue placeholder="全部楼栋" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部楼栋</SelectItem>
                  {campus?.buildings.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[14px] text-muted-foreground" htmlFor="silence-type">
                哪类告警
              </label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger id="silence-type" className="h-11 w-full text-[15px]">
                  <SelectValue placeholder="全部告警类型" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部告警类型</SelectItem>
                  {TYPE_ORDER.map((item) => (
                    <SelectItem key={item} value={item}>
                      {TYPE_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-[14px] text-muted-foreground" htmlFor="silence-duration">
                静音多久
              </label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger id="silence-duration" className="h-11 w-full text-[15px]">
                  <SelectValue placeholder="选择时长" />
                </SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[14px] text-muted-foreground" htmlFor="silence-reason">
              为什么静音
            </label>
            <Select value={reason} onValueChange={setReason}>
              <SelectTrigger id="silence-reason" className="h-11 w-full text-[15px]">
                <SelectValue placeholder="选择原因" />
              </SelectTrigger>
              <SelectContent>
                {REASONS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <p className="rounded-md border border-info/30 bg-info/[0.06] px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">
            静音范围：{campus?.shortName ?? '未选择校区'} ·{' '}
            {building?.name ?? '全部楼栋'} ·{' '}
            {type === 'all' ? '全部告警类型' : TYPE_LABELS[type as keyof typeof TYPE_LABELS]}
            。到期自动恢复，也可以随时在告警中心手动解除。
          </p>
        </div>

        <DialogFooter className="gap-2">
          <Button
            variant="ghost"
            className="h-11 text-[15px]"
            onClick={() => onOpenChange(false)}
          >
            取消
          </Button>
          <Button
            className="h-11 text-[15px]"
            disabled={!campus}
            onClick={submit}
          >
            <BellOff className="size-4" />
            开始静音
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
