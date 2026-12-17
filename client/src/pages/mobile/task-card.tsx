import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ChevronRight,
  ClipboardList,
  Clock,
  MapPin,
  Mic,
  Siren,
} from 'lucide-react';
import { toast } from 'sonner';

import { LevelBadge } from '@/components/security/badges';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { PatrolTask, SecurityEvent } from '@/store/types';

const TASK_STATUS_LABELS: Record<PatrolTask['status'], string> = {
  pending: '待接单',
  accepted: '已接单',
  arrived: '已到场',
  done: '已完成',
};

const TASK_STATUS_STYLES: Record<PatrolTask['status'], string> = {
  pending: 'border-status-pending/40 bg-status-pending/10 text-status-pending',
  accepted: 'border-info/40 bg-info/10 text-info',
  arrived: 'border-primary/40 bg-primary/10 text-primary',
  done: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
};

const clockOf = (value?: string): string => {
  if (!value) return '--:--';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const voiceLength = (text: string): string => {
  const seconds = Math.max(4, Math.min(59, Math.ceil(text.length / 5)));
  return `0:${String(seconds).padStart(2, '0')}`;
};

const VoiceBars: React.FC = () => (
  <span className="ml-auto flex items-end gap-0.5" aria-hidden>
    {[6, 10, 7, 12, 8, 5].map((height: number, index: number) => (
      <span
        key={index}
        className="w-0.5 animate-pulse rounded-sm bg-primary/70"
        style={{ height: `${height}px`, animationDelay: `${index * 120}ms` }}
      />
    ))}
  </span>
);

interface TaskCardProps {
  task: PatrolTask;
  event?: SecurityEvent;
  onComplete: (task: PatrolTask) => void;
  onAccepted?: () => void;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  event,
  onComplete,
  onAccepted,
}) => {
  const { acceptTask, arriveTask, addTaskPhoto, setVoiceNote } = useAppStore();
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [voiceDraft, setVoiceDraft] = useState<string>('');

  const isDone = task.status === 'done';
  const canReport = task.status === 'accepted' || task.status === 'arrived';

  const handleAccept = (): void => {
    acceptTask(task.id);
    toast.success(`已接单：${task.title}`);
    onAccepted?.();
  };

  const handleArrive = (): void => {
    arriveTask(task.id);
    toast.success('到场打卡成功，已写入事件时间线');
  };

  const handlePhoto = (): void => {
    addTaskPhoto(task.id);
    toast.success(`现场照片已回传（${task.photos + 1} 张）`);
  };

  const handleVoiceSubmit = (): void => {
    const text = voiceDraft.trim();
    if (!text) {
      toast.error('请先填写语音转写内容');
      return;
    }
    setVoiceNote(task.id, text);
    setVoiceOpen(false);
    setVoiceDraft('');
    toast.success('语音上报已提交');
  };

  return (
    <article className="rounded-lg border border-border bg-card p-3 transition-colors hover:border-primary/30">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground tnum">
          {task.kind === 'alarm' ? (
            <Siren className="size-3 text-status-l3" />
          ) : (
            <ClipboardList className="size-3 text-primary" />
          )}
          {task.kind === 'alarm' ? '告警处置' : '日常巡检'}
        </span>
        <span className="text-[10px] text-muted-foreground/70 tnum">{task.id}</span>
        <span
          className={cn(
            'ml-auto inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[10px] font-medium',
            TASK_STATUS_STYLES[task.status],
          )}
        >
          {TASK_STATUS_LABELS[task.status]}
        </span>
      </div>

      <h3 className="mt-1.5 text-[13px] font-medium leading-snug break-words">
        {task.title}
      </h3>

      <div className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
        <p className="flex items-start gap-1.5">
          <MapPin className="mt-0.5 size-3 shrink-0" />
          <span className="break-words">{task.location}</span>
        </p>
        <p className="flex items-center gap-1.5 tnum">
          <Clock className="size-3 shrink-0" />
          创建 {clockOf(task.createdAt)}
          {task.priority === 'high' ? (
            <span className="ml-auto rounded-sm border border-status-l2/40 bg-status-l2/10 px-1.5 py-0.5 text-[10px] text-status-l2">
              高优先级
            </span>
          ) : (
            <span className="ml-auto rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              常规
            </span>
          )}
        </p>
      </div>

      {event ? (
        <div className="mt-2 flex items-center gap-2 rounded-md border border-border/70 bg-background/50 px-2 py-1.5">
          <LevelBadge level={event.level} compact className="shrink-0" />
          <span className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground tnum">
            {event.id}
          </span>
          <Link
            to={`/alerts/${event.id}`}
            className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-primary transition-colors hover:text-primary/75"
          >
            查看事件
            <ChevronRight className="size-3" />
          </Link>
        </div>
      ) : null}

      {task.status === 'pending' ? (
        <div className="mt-2.5 space-y-1.5">
          <Button size="sm" className="w-full" onClick={handleAccept}>
            接单
          </Button>
          <p className="text-[10px] text-muted-foreground/80">
            PC 端派单后需在 5 分钟内接单，超时将自动升级提醒。
          </p>
        </div>
      ) : null}

      {task.status === 'accepted' ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-muted-foreground tnum">
            <span>接单 {clockOf(task.acceptAt)}</span>
            <span>待到场</span>
          </div>
          <Button size="sm" className="w-full" onClick={handleArrive}>
            <MapPin />
            到场打卡
          </Button>
        </div>
      ) : null}

      {task.status === 'arrived' ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between rounded-md border border-primary/25 bg-primary/5 px-2 py-1.5 text-[10px] text-primary tnum">
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" />
              到场打卡
            </span>
            <span>{clockOf(task.arriveAt)} · 已同步事件时间线</span>
          </div>
        </div>
      ) : null}

      {canReport ? (
        <div className="mt-2.5 space-y-2 border-t border-border/70 pt-2.5">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">
              现场照片 <span className="text-foreground tnum">{task.photos}</span> 张
            </span>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={handlePhoto}
              aria-label={`现场拍照，当前 ${task.photos} 张`}
            >
              <Camera />
              现场拍照
            </Button>
          </div>

          {task.photos > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: task.photos }).map((_: unknown, index: number) => (
                <span
                  key={index}
                  className="flex size-11 flex-col items-center justify-center gap-0.5 rounded-md border border-border bg-muted/60 text-muted-foreground"
                  aria-label={`现场照片 ${index + 1}`}
                >
                  <Camera className="size-4" />
                  <span className="text-[9px] tnum">{String(index + 1).padStart(2, '0')}</span>
                </span>
              ))}
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-muted-foreground">语音上报</span>
            <Button
              variant="outline"
              size="sm"
              className="ml-auto"
              onClick={() => setVoiceOpen((prev: boolean) => !prev)}
              aria-expanded={voiceOpen}
            >
              <Mic />
              按住说话
            </Button>
          </div>

          {voiceOpen ? (
            <div className="space-y-2 rounded-md border border-border bg-background/60 p-2">
              <Textarea
                rows={3}
                value={voiceDraft}
                onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) =>
                  setVoiceDraft(event.target.value)
                }
                placeholder="语音转写文字，可手动修正后提交"
                aria-label="语音上报转写内容"
                className="text-[12px]"
              />
              <div className="flex justify-end gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setVoiceOpen(false);
                    setVoiceDraft('');
                  }}
                >
                  取消
                </Button>
                <Button size="sm" onClick={handleVoiceSubmit}>
                  提交语音
                </Button>
              </div>
            </div>
          ) : null}

          {task.voiceNote ? (
            <div className="rounded-md border border-primary/25 bg-primary/5 p-2">
              <div className="flex items-center gap-1.5 text-[10px] text-primary">
                <Mic className="size-3" />
                语音摘要
                <span className="tnum">{voiceLength(task.voiceNote)}</span>
                <VoiceBars />
              </div>
              <p className="mt-1 text-[11px] leading-relaxed break-words text-foreground/85">
                {task.voiceNote}
              </p>
            </div>
          ) : null}

          {task.status === 'arrived' ? (
            <Button size="sm" className="w-full" onClick={() => onComplete(task)}>
              处置完成
            </Button>
          ) : null}
        </div>
      ) : null}

      {isDone ? (
        <div className="mt-2.5 space-y-1.5 border-t border-border/70 pt-2.5 text-[10px] text-muted-foreground tnum">
          <div className="flex items-center justify-between">
            <span>完成 {clockOf(task.doneAt)}</span>
            <span>照片 {task.photos} 张</span>
          </div>
          {task.note ? (
            <p className="rounded-md border border-border/70 bg-muted/40 px-2 py-1.5 text-[11px] leading-relaxed break-words text-foreground/80">
              处置说明：{task.note}
            </p>
          ) : null}
          {task.voiceNote ? (
            <div className="rounded-md border border-border/70 bg-muted/40 px-2 py-1.5">
              <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Mic className="size-3" />
                语音摘要
                <span className="tnum">{voiceLength(task.voiceNote)}</span>
                <VoiceBars />
              </div>
              <p className="mt-1 text-[11px] leading-relaxed break-words text-foreground/80">
                {task.voiceNote}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
};
