import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  Lightbulb,
  MapPin,
  Mic,
  Phone,
} from 'lucide-react';
import { toast } from 'sonner';

import { EventSnapshot } from '@/components/security/event-snapshot';
import { LevelBadge } from '@/components/security/badges';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { detectionTone, formatClock } from '@/pages/alerts/utils';
import { useAppStore } from '@/store/app-store';
import { DUTY_PHONE } from '@/store/demo-data';
import { TYPE_LABELS } from '@/store/labels';
import type { EventType, PatrolTask, SecurityEvent } from '@/store/types';

import { DEFAULT_COMPLETE_NOTE } from './complete-sheet';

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
        className="w-0.5 animate-pulse rounded-sm bg-[#124A86]/70"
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

const PhoneButton: React.FC<{ label?: string }> = ({ label }) => (
  <a
    href={`tel:${DUTY_PHONE.replace(/\s/g, '')}`}
    aria-label={label ?? `打给值班室 ${DUTY_PHONE}`}
    className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-[#0f1f2e24] bg-white text-[#124A86] transition-colors active:bg-[#E6EEF8]"
  >
    <Phone className="size-5" />
  </a>
);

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
  const isActive = task.status === 'accepted' || task.status === 'arrived';
  const canReport = !readOnly && isActive;
  const typeLabel = task.kind === 'alarm' ? '告警处置' : '日常巡检';
  const sentCount = (task.photos > 0 ? 1 : 0) + (task.voiceNote ? 1 : 0);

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

  const stepDot = (state: 'done' | 'now' | 'todo') => (
    <span
      className={cn(
        'relative z-10 flex size-6 items-center justify-center rounded-full',
        state === 'done' && 'bg-[#2E6FB8] text-white',
        state === 'now' && 'border-[2.5px] border-[#124A86] bg-white text-[#124A86]',
        state === 'todo' && 'border-2 border-[#D4DDE7] bg-[#F2F5FA]',
      )}
    >
      {state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : null}
      {state === 'now' ? <i className="block size-[9px] rounded-full bg-[#124A86]" /> : null}
    </span>
  );

  return (
    <article className="rounded-[22px] border border-[#0f1f2e14] bg-white p-3 pb-3.5 shadow-[0_1px_2px_rgba(16,31,46,.03)]">
      {event ? (
        <div className="relative overflow-hidden rounded-[14px] bg-[#1b1f1e]">
          <EventSnapshot
            event={event}
            compact
            timestamp={formatClock(event.createdAt)}
            detection={{
              label: TYPE_LABELS[event.type],
              tone: detectionTone(event.type),
              confidence: event.confidence,
            }}
            className="h-[198px] w-full rounded-none border-0"
          />
          <span
            className={cn(
              'absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[12px] font-semibold leading-none backdrop-blur',
              isDone
                ? 'bg-[#EAF5EF]/95 text-[#1B8055]'
                : 'bg-[#FFF3E4]/95 text-[#A8561A]',
            )}
          >
            {isDone ? <Check className="size-3" strokeWidth={3} /> : null}
            {isDone ? '已处置' : `${typeLabel} · ${event.level}`}
          </span>
          <span className="tnum absolute right-2.5 top-2.5 rounded-lg bg-[#0a14119c] px-2 py-1.5 text-[12px] font-medium leading-none text-white">
            {formatClock(event.createdAt)}
          </span>
          {event.cameraId ? (
            <span className="tnum absolute bottom-2.5 left-2.5 rounded-md bg-[#0a141180] px-2 py-1 text-[11px] leading-none text-white/90">
              {event.cameraId}
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex items-center gap-2 px-1 pt-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#E6EEF8] px-2.5 py-1.5 text-[12px] font-semibold leading-none text-[#124A86]">
            {typeLabel}
          </span>
          <span className="tnum ml-auto text-[12px] text-[#8494A3]">{task.id}</span>
        </div>
      )}

      <h3 className="mx-1 mt-3 text-[18px] font-semibold leading-snug tracking-[-0.01em] break-words text-[#10202F]">
        {task.title}
      </h3>
      <div className="mx-1 mt-1.5 flex items-center gap-1.5 text-[14px] text-[#55677A]">
        <MapPin className="size-[15px] shrink-0" />
        <span className="break-words">{task.location}</span>
      </div>

      {/* ---------- 待处理 ---------- */}
      {task.status === 'pending' ? (
        <>
          {!event ? (
            <div className="mx-1 mt-2 flex items-center gap-1.5 text-[13px] text-[#55677A]">
              <Clock className="size-[14px]" />
              <span className="tnum">创建 {clockOf(task.createdAt)}</span>
              <span
                className={cn(
                  'ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-medium',
                  task.priority === 'high'
                    ? 'bg-[#FFF6EA] text-[#A8561A]'
                    : 'bg-[#F1F5FA] text-[#55677A]',
                )}
              >
                {task.priority === 'high' ? '高优先级' : '常规'}
              </span>
            </div>
          ) : null}
          {!readOnly ? (
            event ? (
              <button
                type="button"
                onClick={handleAccept}
                className="mt-3 flex h-12 w-full items-center justify-center gap-1.5 rounded-[14px] bg-[#124A86] text-[16px] font-semibold text-white transition-colors active:bg-[#0B3A6B]"
              >
                开始处理
                <ArrowRight className="size-[18px]" />
              </button>
            ) : (
              <div className="mt-3 flex items-center gap-2.5">
                <PhoneButton />
                <button
                  type="button"
                  onClick={handleAccept}
                  className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#124A86] text-[16px] font-semibold text-white transition-colors active:bg-[#0B3A6B]"
                >
                  开始处理
                  <ArrowRight className="size-[18px]" />
                </button>
              </div>
            )
          ) : null}
        </>
      ) : null}

      {/* ---------- 进行中 ---------- */}
      {isActive ? (
        <>
          <div className="relative mt-3 grid grid-cols-3 rounded-[18px] border border-[#0f1f2e14] bg-white px-1 pb-3 pt-3.5">
            <div className="absolute left-[18%] right-[18%] top-[25px] h-0.5 rounded bg-[#D9E1EA]" />
            <div
              className="absolute left-[18%] top-[25px] h-0.5 rounded bg-[#2E6FB8] transition-all"
              style={{ width: task.status === 'arrived' ? '32%' : '0%' }}
            />
            <div className="relative z-10 flex flex-col items-center text-center">
              {stepDot('done')}
              <b className="mt-1.5 text-[13px] font-semibold text-[#10202F]">已接单</b>
              <span className="tnum mt-0.5 text-[11px] text-[#8494A3]">
                {clockOf(task.acceptAt)}
              </span>
            </div>
            <div className="relative z-10 flex flex-col items-center text-center">
              {stepDot(task.status === 'arrived' ? 'done' : 'todo')}
              <b
                className={cn(
                  'mt-1.5 text-[13px] font-semibold',
                  task.status === 'arrived' ? 'text-[#10202F]' : 'font-medium text-[#8494A3]',
                )}
              >
                已到场
              </b>
              <span className="tnum mt-0.5 text-[11px] text-[#8494A3]">
                {task.arriveAt ? clockOf(task.arriveAt) : '待打卡'}
              </span>
            </div>
            <div className="relative z-10 flex flex-col items-center text-center">
              {stepDot(task.status === 'arrived' ? 'now' : 'todo')}
              <b
                className={cn(
                  'mt-1.5 text-[13px] font-semibold',
                  task.status === 'arrived' ? 'text-[#10202F]' : 'font-medium text-[#8494A3]',
                )}
              >
                现场处理中
              </b>
              <span className="mt-0.5 text-[11px] text-[#8494A3]">
                {task.status === 'arrived' ? '现在' : '到场后开始'}
              </span>
            </div>
          </div>

          {event ? (
            <div className="mt-3 rounded-[20px] border border-[#0f1f2e14] bg-white px-4 py-3.5">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#A8561A]">
                <Lightbulb className="size-4" />
                到现场这样做
              </div>
              <p className="mt-1.5 text-[15px] leading-relaxed text-[#172736]">
                {FIELD_GUIDE[event.type]}
              </p>
              <div className="mt-3 flex items-center gap-1.5 border-t border-[#0f1f2e14] pt-3 text-[12px] text-[#55677A]">
                <LevelBadge level={event.level} compact className="shrink-0" />
                <span className="tnum min-w-0 flex-1 truncate">{event.id}</span>
                <Link
                  to={`/alerts/${event.id}`}
                  className="inline-flex shrink-0 items-center gap-0.5 text-[12px] font-semibold text-[#124A86] transition-colors hover:text-[#0B3A6B]"
                >
                  查看事件
                  <ChevronRight className="size-3.5" />
                </Link>
              </div>
            </div>
          ) : null}

          {canReport ? (
            <>
              <div className="mt-4 flex items-center justify-between px-1.5 text-[13px]">
                <span className="text-[#55677A]">现场回传</span>
                <span className="tnum text-[#8494A3]">已回传 {sentCount} 项</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handlePhoto}
                  aria-label={`现场拍照，当前 ${task.photos} 张`}
                  className="flex items-center gap-2.5 rounded-[18px] border border-[#0f1f2e14] bg-white px-3 py-2.5 text-left transition-colors active:bg-[#F4F8FC]"
                >
                  <span className="flex size-[38px] shrink-0 items-center justify-center rounded-xl bg-[#EDF2F8] text-[#124A86]">
                    <Camera className="size-[19px]" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-[15px] font-semibold leading-tight text-[#10202F]">
                      现场拍照
                    </b>
                    <span className="tnum mt-1 block text-[12px] text-[#55677A]">
                      已拍 {task.photos} 张
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceOpen((prev: boolean) => !prev)}
                  aria-expanded={voiceOpen}
                  className="flex items-center gap-2.5 rounded-[18px] border border-[#0f1f2e14] bg-white px-3 py-2.5 text-left transition-colors active:bg-[#F4F8FC]"
                >
                  <span className="flex size-[38px] shrink-0 items-center justify-center rounded-xl bg-[#EDF2F8] text-[#124A86]">
                    <Mic className="size-[19px]" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-[15px] font-semibold leading-tight text-[#10202F]">
                      语音上报
                    </b>
                    <span className="tnum mt-1 block text-[12px] text-[#55677A]">
                      {task.voiceNote
                        ? `已录 1 条 · ${voiceLength(task.voiceNote)}`
                        : '按住说话'}
                    </span>
                  </span>
                </button>
              </div>

              {voiceOpen ? (
                <div className="mt-2.5 space-y-2 rounded-[18px] border border-[#0f1f2e14] bg-[#F6F8FB] p-3">
                  <Textarea
                    rows={3}
                    value={voiceDraft}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                      setVoiceDraft(e.target.value)
                    }
                    placeholder="语音转写文字，可手动修正后提交"
                    aria-label="语音上报转写内容"
                    className="rounded-xl border-[#D7E0EA] bg-white text-[15px]"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      className="h-9 rounded-xl px-3 text-[14px] font-medium text-[#55677A]"
                      onClick={() => {
                        setVoiceOpen(false);
                        setVoiceDraft('');
                      }}
                    >
                      取消
                    </button>
                    <button
                      type="button"
                      className="h-9 rounded-xl bg-[#124A86] px-4 text-[14px] font-semibold text-white"
                      onClick={handleVoiceSubmit}
                    >
                      提交语音
                    </button>
                  </div>
                </div>
              ) : null}

              {task.voiceNote ? (
                <div className="mt-2.5 rounded-2xl border border-[#124A8629] bg-[#E6EEF880] p-3">
                  <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#124A86]">
                    <Mic className="size-3.5" />
                    语音摘要
                    <span className="tnum">{voiceLength(task.voiceNote)}</span>
                    <VoiceBars />
                  </div>
                  <p className="mt-1 text-[13px] leading-relaxed break-words text-[#172736]">
                    {task.voiceNote}
                  </p>
                </div>
              ) : null}

              <div className="mt-3 flex items-center gap-2.5">
                <PhoneButton label={`打给学校安全负责人 ${DUTY_PHONE}`} />
                {task.status === 'accepted' ? (
                  <button
                    type="button"
                    onClick={handleArrive}
                    className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#124A86] text-[17px] font-semibold text-white transition-colors active:bg-[#0B3A6B]"
                  >
                    <MapPin className="size-[19px]" />
                    到场打卡
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onComplete(task)}
                    className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#124A86] text-[17px] font-semibold text-white transition-colors active:bg-[#0B3A6B]"
                  >
                    <Check className="size-[19px]" strokeWidth={2.5} />
                    做完了
                  </button>
                )}
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {/* ---------- 已完成 ---------- */}
      {isDone ? (
        <>
          <div className="mx-1 mt-3 rounded-[14px] border border-[#0f1f2e12] bg-[#F7F9FC] px-3 py-2.5">
            <span className="tnum block text-[12px] text-[#8494A3]">
              现场说明{task.doneAt ? ` · ${clockOf(task.doneAt)}` : ''}
            </span>
            <p className="mt-1 text-[14px] leading-relaxed break-words text-[#172736]">
              {task.note || DEFAULT_COMPLETE_NOTE}
            </p>
          </div>
          {task.voiceNote ? (
            <div className="mt-2.5 rounded-2xl border border-[#0f1f2e12] bg-[#F7F9FC] p-3">
              <div className="flex items-center gap-1.5 text-[12px] text-[#55677A]">
                <Mic className="size-3.5" />
                语音摘要
                <span className="tnum">{voiceLength(task.voiceNote)}</span>
              </div>
              <p className="mt-1 text-[13px] leading-relaxed break-words text-[#172736]">
                {task.voiceNote}
              </p>
            </div>
          ) : null}
          <div className="mx-1 mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-[#1B8055]">
            <CircleCheck className="size-[16px]" />
            已完成，已同步值班室
            {event ? (
              <Link
                to={`/alerts/${event.id}`}
                className="ml-auto inline-flex items-center gap-0.5 text-[13px] font-semibold text-[#124A86]"
              >
                查看事件
                <ChevronRight className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </>
      ) : null}
    </article>
  );
};