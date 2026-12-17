import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ChevronRight,
  ClipboardList,
  Clock,
  Lightbulb,
  MapPin,
  Mic,
  Phone,
  Siren,
} from 'lucide-react';
import { toast } from 'sonner';

import { EventSnapshot } from '@/components/security/event-snapshot';
import { LevelBadge } from '@/components/security/badges';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { detectionTone, formatClock } from '@/pages/alerts/utils';
import { useAppStore } from '@/store/app-store';
import { DUTY_PHONE } from '@/store/demo-data';
import { TYPE_LABELS } from '@/store/labels';
import type { EventType, PatrolTask, SecurityEvent } from '@/store/types';

/** 到现场后一句话怎么做——面向老年保安的大白话指引。 */
const FIELD_GUIDE: Record<EventType, string> = {
  fire: '先确认有没有人受伤；火小用灭火器扑救，火大立刻撤到安全处并回报，不要坐电梯。',
  smoke: '先找到哪里在冒烟；是蒸汽或灰尘就拍照说明，看到明火立刻回报并撤离。',
  crowd: '先疏导人群、让出通道；有人倒地马上大喊停下，并打电话给学校安全负责人。',
  fall: '先看伤者有没有意识、能不能呼吸；不要随意搬动，需要时打 120 并叫校医。',
  intrusion: '保持距离，先问清身份和来意；对方不配合立刻回报，不要单独和人冲突。',
  device: '看看设备是不是断电、被挡住或坏了，拍照回传，配合运维处理。',
  guard_phone: '提醒当班保安收起手机、面向通道值守，拍照回传即可。',
  guard_sleep: '先把人叫醒，问清有没有不舒服、能不能正常回答；异常马上回报并叫校医。',
  guard_absent: '先问是不是有人替班或临时去卫生间；超过 10 分钟没回岗立刻回报。',
  health_risk: '马上到场看意识和呼吸；叫不醒或没呼吸，立刻打 120、做心肺复苏，同时回报学校安全负责人。',
  vehicle_intrusion: '不要站在车前拦！记住车牌和车型，立刻回报学校安全负责人，并通知门岗落下道闸。',
  vehicle_speed: '记下车牌、车型和时间，通知门岗提醒司机减速，自己站到路边安全处。',
  conflict: '先大声喝止并叫支援，不要空手拉架；有人受伤或拿器械，立刻打 110 并回报。',
};

const TASK_STATUS_LABELS: Record<PatrolTask['status'], string> = {
  pending: '待处理',
  accepted: '处理中',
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
  readOnly?: boolean;
}

export const TaskCard: React.FC<TaskCardProps> = ({
  task,
  event,
  onComplete,
  onAccepted,
  readOnly = false,
}) => {
  const { acceptTask, arriveTask, addTaskPhoto, setVoiceNote } = useAppStore();
  const [voiceOpen, setVoiceOpen] = useState<boolean>(false);
  const [voiceDraft, setVoiceDraft] = useState<string>('');

  const isDone = task.status === 'done';
  const canReport = !readOnly && (task.status === 'accepted' || task.status === 'arrived');

  const handleAccept = (): void => {
    acceptTask(task.id);
    toast.success(`已开始处理：${task.title}`);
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

      <h3 className="mt-1.5 text-[16px] font-semibold leading-snug break-words">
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
        <>
          <div className="mt-2 overflow-hidden rounded-md border border-border">
            <EventSnapshot
              event={event}
              timestamp={formatClock(event.createdAt)}
              detection={{
                label: TYPE_LABELS[event.type],
                tone: detectionTone(event.type),
                confidence: event.confidence,
              }}
              className="h-[112px] w-full"
            />
          </div>
          <div className="mt-2 rounded-md border border-status-l2/40 bg-status-l2/[0.07] px-2.5 py-2">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-status-l2">
              <Lightbulb className="size-3.5" />
              到现场这样做
            </p>
            <p className="mt-1 text-[14px] leading-relaxed text-foreground/90">
              {FIELD_GUIDE[event.type]}
            </p>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-md border border-border/70 bg-background/50 px-2 py-1.5">
            <LevelBadge level={event.level} compact className="shrink-0" />
            <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground tnum">
              {event.id}
            </span>
            <Link
              to={`/alerts/${event.id}`}
              className="inline-flex shrink-0 items-center gap-0.5 text-[12px] text-primary transition-colors hover:text-primary/75"
            >
              查看事件
              <ChevronRight className="size-3" />
            </Link>
          </div>
          {!isDone ? (
            <Button
              asChild
              variant="outline"
              className="mt-2 h-10 w-full text-[15px]"
            >
              <a href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}>
                <Phone />
                打给学校安全负责人 {DUTY_PHONE}
              </a>
            </Button>
          ) : null}
        </>
      ) : null}

      {task.status === 'pending' && !readOnly ? (
        <div className="mt-2.5 space-y-1.5">
          <Button className="h-11 w-full text-[16px] font-medium" onClick={handleAccept}>
            开始处理
          </Button>
        </div>
      ) : null}

      {task.status === 'accepted' && !readOnly ? (
        <div className="mt-2.5 space-y-2">
          <div className="flex items-center justify-between text-[10px] text-muted-foreground tnum">
            <span>开始处理 {clockOf(task.acceptAt)}</span>
            <span>待到场</span>
          </div>
          <Button className="h-11 w-full text-[16px] font-medium" onClick={handleArrive}>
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
              语音转写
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
            <Button className="h-11 w-full text-[16px] font-medium" onClick={() => onComplete(task)}>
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
