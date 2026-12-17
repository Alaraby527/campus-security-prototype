import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState, PageHeader, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { TYPE_LABELS } from '@/store/labels';
import type { GuardReminderStatus } from '@/store/types';

const STATUS_META: Record<
  GuardReminderStatus,
  { label: string; style: string; accent: string; flow: string; step: string }
> = {
  reminded: {
    label: '已提醒本人',
    style: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
    accent: 'border-l-status-l2',
    flow: '当前流转：当班保安本人（手机端）',
    step: '系统先现场提醒本人，10 分钟内可点「我在岗」或「申请异议」，暂不上报。',
  },
  appealed: {
    label: '已申请异议 · 待学校安全负责人复核',
    style: 'border-primary/40 bg-primary/10 text-primary',
    accent: 'border-l-primary',
    flow: '当前流转：学校安全负责人复核',
    step: '学校安全负责人看片段和排班：采信 → 提醒误报、不计考核；不采信 → 一级上报并安排顶岗。',
  },
  escalated_l1: {
    label: '一级上报 · 学校安全负责人',
    style: 'border-status-l3/40 bg-status-l3/10 text-status-l3',
    accent: 'border-l-status-l3',
    flow: '已流转：学校安全负责人（主送，安排顶岗）',
    step: '学校安全负责人安排顶岗并督促整改；仍未整改则二级上报区域安全负责人。',
  },
  escalated_l2: {
    label: '二级上报 · 区域安全负责人',
    style: 'border-status-l3/40 bg-status-l3/15 text-status-l3',
    accent: 'border-l-status-l3',
    flow: '已流转：区域安全负责人（计入考核）',
    step: '计入月报考核，由学校安全负责人跟进整改闭环，区域安全负责人复核。',
  },
  answered: {
    label: '本人在岗应答 · 已关闭',
    style: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
    accent: 'border-l-status-closed',
    flow: '本人已应答，流程结束',
    step: '确认在岗，不计考核。',
  },
  appeal_accepted: {
    label: '异议成立 · 提醒误报',
    style: 'border-status-closed/35 bg-status-closed/10 text-status-closed',
    accent: 'border-l-status-closed',
    flow: '学校安全负责人已采信，流程结束',
    step: '标记提醒误报，不计考核。',
  },
  closed: {
    label: '已关闭',
    style: 'border-border bg-muted text-muted-foreground',
    accent: 'border-l-muted-foreground/40',
    flow: '流程结束',
    step: '已闭环。',
  },
};

const ACTIVE_STATUSES: GuardReminderStatus[] = [
  'reminded',
  'appealed',
  'escalated_l1',
  'escalated_l2',
];

const timeOf = (value?: string) => {
  if (!value) return '--:--';
  const d = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const AttendancePage: React.FC = () => {
  const {
    state,
    currentUser,
    escalateGuardReminder,
    reviewGuardAppeal,
  } = useAppStore();
  const [params] = useSearchParams();
  const focus = params.get('focus');
  const [onlyActive, setOnlyActive] = useState(false);

  const campusScope = state.activeCampusId || 'c_east';
  const inScope = (campusId: string) =>
    campusScope === 'all' || campusId === campusScope;

  const reminders = useMemo(() => {
    const order: Record<string, number> = {
      reminded: 0,
      appealed: 1,
      escalated_l1: 2,
      escalated_l2: 3,
      answered: 4,
      appeal_accepted: 5,
      closed: 6,
    };
    return [...(state.guardReminders ?? [])]
      .filter((item) => inScope(item.campusId))
      .filter((item) => !onlyActive || ACTIVE_STATUSES.includes(item.status))
      .sort((a, b) => {
        const byStatus = (order[a.status] ?? 9) - (order[b.status] ?? 9);
        if (byStatus !== 0) return byStatus;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [onlyActive, state.guardReminders, campusScope]);

  const shifts = (state.dutyShifts ?? []).filter((item) =>
    inScope(item.campusId),
  );
  const tracks = (state.patrolTracks ?? []).filter((item) =>
    inScope(item.campusId),
  );

  useEffect(() => {
    if (!focus) return;
    const el = document.getElementById(`reminder-${focus}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [focus]);

  const activeCount = (state.guardReminders ?? []).filter(
    (item) => inScope(item.campusId) && ACTIVE_STATUSES.includes(item.status),
  ).length;

  const roleHint =
    currentUser?.role === 'safety'
      ? '学校安全负责人：复核保安异议、接收一级上报并安排顶岗，跟进整改闭环。'
      : '区域安全负责人：接收二级上报，结合各校区在岗情况做考核与排班改进。';
  const canReview = currentUser?.role === 'safety';
  const canEscalateL2 = currentUser?.role === 'safety' || currentUser?.role === 'ops';

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="在岗与巡逻"
        description="保安在岗识别先提醒本人、可申请异议，达到阈值再逐级上报；同时查看今日排班和巡逻轨迹。"
      >
        <span className="rounded-md border border-info/30 bg-info/[0.06] px-2.5 py-1 text-[12px] leading-relaxed text-info sm:text-xs">
          {roleHint}
        </span>
      </PageHeader>

      <Panel
        title="在岗异常提醒"
        subtitle={`共 ${reminders.length} 条 · 处理中 ${activeCount} 条 · 先提醒本人 → 可申请异议 → 逐级上报`}
        extra={
          <div className="flex shrink-0 items-center gap-1 rounded-md border border-border p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setOnlyActive(false)}
              className={cn(
                'whitespace-nowrap rounded px-2 py-1 transition-colors',
                !onlyActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              全部
            </button>
            <button
              type="button"
              onClick={() => setOnlyActive(true)}
              className={cn(
                'whitespace-nowrap rounded px-2 py-1 transition-colors',
                onlyActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              只看处理中
            </button>
          </div>
        }
        bodyClassName="divide-y divide-border"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          <span className="rounded bg-card px-2 py-1">① 现场提醒保安本人（10 分钟内可申请异议）</span>
          <span>→</span>
          <span className="rounded bg-card px-2 py-1">② 达到阈值：一级上报学校安全负责人（核实、安排顶岗）</span>
          <span>→</span>
          <span className="rounded bg-card px-2 py-1">③ 异议复核：学校安全负责人（采信不计考核 / 不采信仍上报）</span>
          <span>→</span>
          <span className="rounded bg-card px-2 py-1">④ 仍未整改：二级上报区域安全负责人（计入月报）</span>
        </div>
        {reminders.length === 0 ? (
          <EmptyState
            title="当前没有在岗异常提醒"
            description="识别到睡岗、玩手机、脱岗时会在这里出现，可在顶栏「模拟演示」注入一条试试。"
          />
        ) : (
          reminders.map((item) => {
            const meta = STATUS_META[item.status];
            const focused = focus === item.id;
            return (
              <div
                key={item.id}
                id={`reminder-${item.id}`}
                className={cn(
                  'space-y-3 border-l-4 px-4 py-4',
                  meta.accent,
                  focused && 'bg-primary/[0.04] ring-2 ring-inset ring-primary/40',
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold">
                        {item.buildingName} · {item.areaName}
                      </span>
                      <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                        {TYPE_LABELS[item.type]}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      当班保安：{item.guardName} · 发现时间 {timeOf(item.createdAt)}
                      {item.appealDeadline && item.status === 'reminded'
                        ? ` · 异议截止 ${timeOf(item.appealDeadline)}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'rounded-sm border px-2 py-1 text-xs font-medium',
                      meta.style,
                    )}
                  >
                    {meta.label}
                  </span>
                </div>

                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs leading-relaxed">
                  <p className="font-medium text-foreground">{meta.flow}</p>
                  <p className="mt-0.5 text-muted-foreground">{meta.step}</p>
                  {item.appealReason ? (
                    <p className="mt-1 text-muted-foreground">
                      异议原因：{item.appealReason}
                      {item.appealNote ? `（${item.appealNote}）` : ''}
                    </p>
                  ) : null}
                </div>

                {item.status === 'reminded' && canEscalateL2 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      演示：保安本人 10 分钟内未应答且未回岗
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        escalateGuardReminder(item.id);
                        toast.success('已一级上报：学校安全负责人（安排顶岗）');
                      }}
                    >
                      模拟超时 → 一级上报
                    </Button>
                  </div>
                ) : null}

                {item.status === 'appealed' ? (
                  canReview ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        演示：学校安全负责人复核后
                      </span>
                      <Button
                        size="sm"
                        onClick={() => {
                          reviewGuardAppeal(item.id, true);
                          toast.success('已采信异议：标记提醒误报，不计考核');
                        }}
                      >
                        采信异议（误报）
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          reviewGuardAppeal(item.id, false);
                          toast.warning('已不采信异议：一级上报学校安全负责人并安排顶岗');
                        }}
                      >
                        不采信 · 一级上报
                      </Button>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      等待学校安全负责人复核，当前角色仅查看。
                    </p>
                  )
                ) : null}

                {item.status === 'escalated_l1' && canEscalateL2 ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      演示：学校安全负责人核实后仍未整改
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        escalateGuardReminder(item.id);
                        toast.error('已二级上报：区域安全负责人，计入月报考核');
                      }}
                    >
                      仍未整改 → 二级上报
                    </Button>
                  </div>
                ) : null}

                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer select-none text-xs text-primary">
                    查看流转记录（{item.timeline.length} 条）
                  </summary>
                  <ul className="mt-2 space-y-1.5 border-l border-border pl-3">
                    {item.timeline.map((node) => (
                      <li key={node.id}>
                        <span className="mr-1.5 tnum text-muted-foreground">
                          {node.time}
                        </span>
                        <span className="font-medium text-foreground">
                          {node.title}
                        </span>
                        <span className="ml-1">· {node.actor}</span>
                        {node.note ? (
                          <p className="mt-0.5 text-muted-foreground">{node.note}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
            );
          })
        )}
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel
          title="今日排班"
          subtitle={`${shifts.length} 个值班岗位 · 排班由学校安全负责人维护`}
          bodyClassName="divide-y divide-border"
        >
          {shifts.map((shift) => {
            const activeReminder = (state.guardReminders ?? []).find(
              (item) =>
                item.guardName === shift.guardName &&
                item.campusId === shift.campusId &&
                item.buildingName === shift.buildingName &&
                ACTIVE_STATUSES.includes(item.status),
            );
            const stateLabel = activeReminder
              ? '在岗异常提醒中'
              : shift.status === 'online'
                ? '在岗'
                : '未上线';
            return (
              <div
                key={shift.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    {shift.buildingName} · {shift.post}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <UserCheck className="size-3.5" />
                      {shift.guardName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" />
                      {shift.shift}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" />
                      {shift.phone}
                    </span>
                  </p>
                </div>
                <span
                  className={cn(
                    'rounded-sm border px-2 py-0.5 text-xs font-medium',
                    activeReminder
                      ? 'border-status-pending/40 bg-status-pending/10 text-status-pending'
                      : shift.status === 'online'
                        ? 'border-status-online/40 bg-status-online/10 text-status-online'
                        : 'border-border bg-muted text-muted-foreground',
                  )}
                >
                  {stateLabel}
                </span>
              </div>
            );
          })}
        </Panel>

        <Panel
          title="今日巡逻点位与轨迹"
          subtitle={`${tracks.length} 条巡逻路线 · 已打卡 / 待打卡 / 超时遗漏`}
          bodyClassName="divide-y divide-border"
        >
          {tracks.map((track) => {
            const done = track.points.filter((p) => p.status === 'done').length;
            const missed = track.points.filter((p) => p.status === 'missed').length;
            const pending = track.points.filter((p) => p.status === 'pending').length;
            const total = track.points.length;
            const rate = total ? Math.round((done / total) * 100) : 0;
            return (
              <div key={track.id} className="space-y-2.5 px-4 py-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {track.patrolName} · {track.zone}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3.5" />
                      最近出现：{track.lastSeen}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={cn(
                        'rounded-sm border px-2 py-0.5 text-xs font-medium',
                        track.status === 'done'
                          ? 'border-status-closed/35 bg-status-closed/10 text-status-closed'
                          : 'border-info/40 bg-info/10 text-info',
                      )}
                    >
                      {track.status === 'done' ? '已完成' : '巡逻中'}
                    </span>
                    <p className="mt-1 text-xs text-muted-foreground">
                      完成 {done}/{total}（{rate}%）
                      {missed ? ` · 遗漏 ${missed} 个` : ''}
                      {pending ? ` · 待打卡 ${pending} 个` : ''}
                    </p>
                  </div>
                </div>
                <ol className="flex flex-wrap gap-2">
                  {track.points.map((point) => (
                    <li
                      key={point.id}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs',
                        point.status === 'done'
                          ? 'border-status-closed/35 bg-status-closed/[0.06] text-status-closed'
                          : point.status === 'missed'
                            ? 'border-destructive/40 bg-destructive/10 text-destructive'
                            : 'border-border bg-muted/40 text-muted-foreground',
                      )}
                    >
                      {point.status === 'done' ? (
                        <CheckCircle2 className="size-3.5" />
                      ) : point.status === 'missed' ? (
                        <AlertTriangle className="size-3.5" />
                      ) : (
                        <Clock className="size-3.5" />
                      )}
                      <span className="font-medium">{point.label}</span>
                      <span className="tnum">{point.time}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </Panel>
      </div>
    </div>
  );
};

export default AttendancePage;
