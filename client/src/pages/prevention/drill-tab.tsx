import React, { useMemo, useState } from 'react';
import { Inbox, Play, Plus, Timer } from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { DrillRecord } from '@/store/types';

import { formatDateTime, formatDuration, percent } from './risk';

const DRILL_TYPE_LABELS: Record<DrillRecord['type'], string> = {
  fire: '消防演练',
  evacuation: '防踩踏疏散',
  defense: '防暴演练',
};

const DRILL_TYPE_STYLES: Record<DrillRecord['type'], string> = {
  fire: 'border-status-l3/40 bg-status-l3/12 text-status-l3',
  evacuation: 'border-info/40 bg-info/10 text-info',
  defense: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
};

const DRILL_STATUS_STYLES: Record<DrillRecord['status'], string> = {
  ongoing: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  done: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
};

const DRILL_STATUS_LABELS: Record<DrillRecord['status'], string> = {
  ongoing: '进行中',
  done: '已完成',
};

const DrillTab: React.FC = () => {
  const { state, campuses, startDrill, finishDrill } = useAppStore();
  const { drills, activeCampusId } = state;

  const defaultCampusId =
    activeCampusId === 'all' ? campuses[0]?.id ?? '' : activeCampusId;
  const [open, setOpen] = useState<boolean>(false);
  const [campusId, setCampusId] = useState<string>(defaultCampusId);
  const [drillType, setDrillType] = useState<DrillRecord['type']>('fire');

  const scopedDrills = useMemo(
    () =>
      drills
        .filter((drill) => activeCampusId === 'all' || drill.campusId === activeCampusId)
        .slice()
        .sort(
          (a, b) =>
            new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
        ),
    [drills, activeCampusId],
  );

  const campusName = (id: string): string =>
    campuses.find((campus) => campus.id === id)?.shortName ?? '未知校区';

  const handleStart = (): void => {
    if (!campusId) {
      toast.error('请先选择演练校区');
      return;
    }
    const drillId = startDrill(campusId, drillType);
    setOpen(false);
    toast.success('演练已发起', {
      description: `${campusName(campusId)} · ${DRILL_TYPE_LABELS[drillType]}，记录号 ${drillId}`,
    });
  };

  const handleFinish = (drill: DrillRecord): void => {
    finishDrill(drill.id);
    toast.success(`${drill.name} 已结束`, {
      description: '演练时长与各节点时间已写入演练记录',
    });
  };

  return (
    <div className="space-y-4">
      <Panel
        title="演练模式"
        subtitle="模拟真实告警链路：消防疏散、防踩踏、防暴处突三类演练都能发起并沉淀记录"
        extra={
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground tnum">
              共 {scopedDrills.length} 场 · 进行中{' '}
              {scopedDrills.filter((drill) => drill.status === 'ongoing').length}
            </span>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="size-4" />
                  发起演练
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[420px]">
                <DialogHeader>
                  <DialogTitle>发起演练</DialogTitle>
                  <DialogDescription>
                    选择校区与演练类型，系统会立即生成一场进行中的演练记录。
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3 py-2">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] text-muted-foreground">
                      演练校区
                    </span>
                    <Select value={campusId} onValueChange={setCampusId}>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="选择校区" />
                      </SelectTrigger>
                      <SelectContent>
                        {campuses.map((campus) => (
                          <SelectItem key={campus.id} value={campus.id}>
                            {campus.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="block text-[11px] text-muted-foreground">
                      演练类型
                    </span>
                    <Select
                      value={drillType}
                      onValueChange={(value: string) =>
                        setDrillType(
                          value === 'evacuation'
                            ? 'evacuation'
                            : value === 'defense'
                              ? 'defense'
                              : 'fire',
                        )
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="选择类型" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fire">消防演练</SelectItem>
                        <SelectItem value="evacuation">防踩踏疏散</SelectItem>
                        <SelectItem value="defense">防暴演练</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
                    取消
                  </Button>
                  <Button size="sm" onClick={handleStart}>
                    <Play className="size-3.5" />
                    开始演练
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        }
        bodyClassName="p-4"
      >
        {scopedDrills.length === 0 ? (
          <EmptyState
            title="还没有演练记录"
            description="发起一次演练即可验证声光、广播与疏散引导链路，结束后自动沉淀时长与人数。"
            icon={<Inbox className="size-4" />}
            action={
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus className="size-3.5" />
                发起演练
              </Button>
            }
          />
        ) : (
          <div className="grid gap-3 xl:grid-cols-2">
            {scopedDrills.map((drill) => {
              const doneNodes = drill.nodes.filter((node) => node.done).length;
              const evacuateRate = percent(drill.evacuated, drill.total);
              return (
                <div
                  key={drill.id}
                  className="rounded-lg border border-border bg-background/40 p-4 transition-colors duration-200 hover:border-border/80 hover:bg-accent/25"
                  data-ai-section-type="card-stat"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                        DRILL_TYPE_STYLES[drill.type],
                      )}
                    >
                      {DRILL_TYPE_LABELS[drill.type]}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                        DRILL_STATUS_STYLES[drill.status],
                      )}
                    >
                      {DRILL_STATUS_LABELS[drill.status]}
                    </span>
                    <span className="ml-auto font-mono text-[11px] text-muted-foreground tnum">
                      {drill.id}
                    </span>
                  </div>

                  <p className="mt-2 truncate text-[13px] font-medium">
                    {drill.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground tnum">
                    {campusName(drill.campusId)} · {formatDateTime(drill.startedAt)}
                  </p>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-md border border-border bg-card/60 px-3 py-2 text-center">
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {drill.type === 'defense' ? '处置用时' : '疏散时长'}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium tnum">
                        {drill.status === 'ongoing'
                          ? '计时中'
                          : formatDuration(drill.durationSec)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {drill.type === 'defense' ? '到位人数' : '到达集合点'}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium tnum">
                        {drill.evacuated}/{drill.total}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground">
                        {drill.type === 'defense' ? '到位率' : '疏散率'}
                      </p>
                      <p className="mt-0.5 text-[13px] font-medium tnum">
                        {evacuateRate}%
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>
                        节点完成 {doneNodes}/{drill.nodes.length}
                      </span>
                      <span className="tnum">
                        {percent(doneNodes, drill.nodes.length)}%
                      </span>
                    </div>
                    <div className="mt-1 h-1 w-full overflow-hidden rounded-sm bg-muted">
                      <div
                        className="h-full bg-primary transition-all duration-300"
                        style={{
                          width: `${percent(doneNodes, drill.nodes.length)}%`,
                        }}
                      />
                    </div>
                    <ul className="mt-2 space-y-1">
                      {drill.nodes.map((node) => (
                        <li
                          key={node.label}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span
                            className={cn(
                              'flex items-center gap-1.5',
                              node.done
                                ? 'text-foreground/90'
                                : 'text-muted-foreground',
                            )}
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 rounded-full',
                                node.done ? 'bg-primary' : 'bg-muted-foreground/40',
                              )}
                            />
                            {node.label}
                          </span>
                          <span className="font-mono text-muted-foreground tnum">
                            {node.time}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {drill.status === 'ongoing' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3 w-full"
                      onClick={() => handleFinish(drill)}
                    >
                      <Timer className="size-3.5" />
                      结束演练
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
};

export default DrillTab;
