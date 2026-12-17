import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Database,
  Download,
  Eye,
  Inbox,
  RotateCcw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

import { LevelBadge, TypeTag } from '@/components/security/badges';
import { MetricCard } from '@/components/security/metric-card';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { TYPE_PLAIN } from '@/store/labels';
import type {
  ReviewLabel,
  ReviewSample,
  ReviewSampleStatus,
} from '@/store/types';

import { formatDateTime } from './risk';

const LABEL_META: Record<ReviewLabel, { text: string; style: string }> = {
  true_alarm: {
    text: '真实告警',
    style: 'border-status-online/35 bg-status-online/10 text-status-online',
  },
  false_alarm: {
    text: '误报',
    style: 'border-border bg-muted/60 text-muted-foreground',
  },
};

const STATUS_META: Record<
  ReviewSampleStatus,
  { text: string; style: string }
> = {
  pending: {
    text: '待复核',
    style: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  },
  in_dataset: {
    text: '已入评测集',
    style: 'border-primary/40 bg-primary/10 text-primary',
  },
  excluded: {
    text: '不采用',
    style: 'border-border bg-muted/50 text-muted-foreground',
  },
};

const SOURCE_TEXT: Record<ReviewSample['source'], string> = {
  auto_false_alarm: '标记误报时自动沉淀',
  auto_closed: '生成报告时自动沉淀',
  manual: '手动加入',
};

const pad = (value: number): string => String(value).padStart(2, '0');

const SamplesTab: React.FC = () => {
  const {
    state,
    campuses,
    setReviewSampleStatus,
  } = useAppStore();
  const [statusFilter, setStatusFilter] = useState<'all' | ReviewSampleStatus>('all');
  const [labelFilter, setLabelFilter] = useState<'all' | ReviewLabel>('all');

  const scopedSamples = useMemo(
    () =>
      state.reviewSamples
        .filter(
          (sample) =>
            state.activeCampusId === 'all' ||
            sample.campusId === state.activeCampusId,
        )
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [state.reviewSamples, state.activeCampusId],
  );

  const filteredSamples = useMemo(
    () =>
      scopedSamples.filter((sample) => {
        if (statusFilter !== 'all' && sample.status !== statusFilter) return false;
        if (labelFilter !== 'all' && sample.label !== labelFilter) return false;
        return true;
      }),
    [scopedSamples, statusFilter, labelFilter],
  );

  const stats = useMemo(() => {
    const total = scopedSamples.length;
    const pending = scopedSamples.filter((s) => s.status === 'pending').length;
    const inDataset = scopedSamples.filter((s) => s.status === 'in_dataset').length;
    const falseCount = scopedSamples.filter((s) => s.label === 'false_alarm').length;
    return {
      total,
      pending,
      inDataset,
      falseCount,
      falseRate: total ? Math.round((falseCount / total) * 100) : 0,
    };
  }, [scopedSamples]);

  const campusName = (campusId: string): string =>
    campuses.find((campus) => campus.id === campusId)?.shortName ?? campusId;

  const resetFilters = (): void => {
    setStatusFilter('all');
    setLabelFilter('all');
  };

  const updateStatus = (
    sample: ReviewSample,
    status: ReviewSampleStatus,
  ): void => {
    setReviewSampleStatus(sample.id, status);
    const label = STATUS_META[status].text;
    toast.success(`样本已标记为「${label}」`, {
      description: `${sample.eventId} · ${sample.buildingName}${sample.areaName}`,
    });
  };

  const exportDataset = (): void => {
    const items = scopedSamples.filter((sample) => sample.status === 'in_dataset');
    if (items.length === 0) {
      toast.error('还没有入评测集的样本', {
        description: '先在下面点「入评测集」，再导出给模型评测或规则调整使用。',
      });
      return;
    }
    const payload = {
      exportedAt: new Date().toISOString(),
      boundary: 'campus-safety-prototype-demo-local-only',
      campusScope: state.activeCampusId,
      total: items.length,
      samples: items.map((sample) => {
        const event = state.events.find((item) => item.id === sample.eventId);
        return {
          sampleId: sample.id,
          eventId: sample.eventId,
          campusId: sample.campusId,
          buildingName: sample.buildingName,
          areaName: sample.areaName,
          type: sample.type,
          level: sample.level,
          label: sample.label,
          reason: sample.reason,
          source: sample.source,
          triggerReason: event?.triggerReason,
          vlmConclusion: event?.vlm?.conclusion,
          vlmConfidence: event?.vlm?.confidence,
          vlmBasis: event?.vlm?.basis,
        };
      }),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const date = new Date();
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `campus-safety-eval-samples-${date.getFullYear()}${pad(
      date.getMonth() + 1,
    )}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`已导出 ${items.length} 条评测样本`, {
      description: 'JSON 文件在本机下载，仅含原型演示数据，没有上传服务器',
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4">
        <MetricCard
          label="复核样本总数"
          value={stats.total}
          unit="条"
          hint="真实告警 + 误报"
          icon={<Database className="size-4" />}
          accent
        />
        <MetricCard
          label="待复核"
          value={stats.pending}
          unit="条"
          hint="等负责人筛一遍"
          icon={<Inbox className="size-4" />}
        />
        <MetricCard
          label="已入评测集"
          value={stats.inDataset}
          unit="条"
          hint="可导出给模型评测"
          icon={<CheckCircle2 className="size-4" />}
        />
        <MetricCard
          label="误报样本"
          value={stats.falseCount}
          unit="条"
          hint={`占当前样本 ${stats.falseRate}%`}
          icon={<ShieldAlert className="size-4" />}
        />
      </div>

      <Panel
        title="复核样本队列"
        subtitle="把确认过的真实告警和误报留下来，作为模型评测与规则调整的样本（仅存本机浏览器）"
        extra={
          <Button size="sm" className="h-10 text-[14px]" onClick={exportDataset}>
            <Download className="size-4" />
            导出评测集
          </Button>
        }
        bodyClassName="p-0"
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3">
          <Select
            value={statusFilter}
            onValueChange={(value: string) =>
              setStatusFilter(value as 'all' | ReviewSampleStatus)
            }
          >
            <SelectTrigger className="h-10 w-full text-[15px] sm:w-[150px]" aria-label="按样本状态筛选">
              <SelectValue placeholder="处理状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="pending">待复核</SelectItem>
              <SelectItem value="in_dataset">已入评测集</SelectItem>
              <SelectItem value="excluded">不采用</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={labelFilter}
            onValueChange={(value: string) =>
              setLabelFilter(value as 'all' | ReviewLabel)
            }
          >
            <SelectTrigger className="h-10 w-full text-[15px] sm:w-[150px]" aria-label="按样本结论筛选">
              <SelectValue placeholder="样本结论" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部结论</SelectItem>
              <SelectItem value="true_alarm">真实告警</SelectItem>
              <SelectItem value="false_alarm">误报</SelectItem>
            </SelectContent>
          </Select>

          {(statusFilter !== 'all' || labelFilter !== 'all') && (
            <Button
              variant="ghost"
              size="sm"
              className="h-10 text-[14px]"
              onClick={resetFilters}
            >
              <RotateCcw className="size-4" />
              清除筛选
            </Button>
          )}

          <span className="ml-auto text-[13px] text-muted-foreground tnum">
            找到 {filteredSamples.length} 条，共 {scopedSamples.length} 条
          </span>
        </div>

        {filteredSamples.length === 0 ? (
          <EmptyState
            title={
              scopedSamples.length === 0 ? '还没有复核样本' : '没有符合条件的样本'
            }
            description={
              scopedSamples.length === 0
                ? '在告警中心标记误报或生成事件报告并闭环后，系统会自动把事件沉淀到这里，也可以在事件详情手动加入。'
                : '换个筛选条件再试试，或者把筛选清掉看全部样本。'
            }
            icon={<Database className="size-4" />}
            action={
              scopedSamples.length === 0 ? (
                <Button asChild variant="outline" size="sm" className="h-10 text-[14px]">
                  <Link to="/alerts">去告警中心</Link>
                </Button>
              ) : (
                <Button variant="outline" size="sm" className="h-10 text-[14px]" onClick={resetFilters}>
                  清除筛选条件
                </Button>
              )
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {filteredSamples.map((sample) => {
              const labelMeta = LABEL_META[sample.label];
              const statusMeta = STATUS_META[sample.status];
              return (
                <li
                  key={sample.id}
                  className="px-4 py-3 transition-colors hover:bg-muted/25"
                >
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between lg:gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <LevelBadge level={sample.level} compact />
                        <TypeTag type={sample.type} />
                        <span
                          className={cn(
                            'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                            labelMeta.style,
                          )}
                        >
                          {labelMeta.text}
                        </span>
                        <span
                          className={cn(
                            'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                            statusMeta.style,
                          )}
                        >
                          {statusMeta.text}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground tnum">
                          {sample.id}
                        </span>
                      </div>

                      <p className="mt-1.5 text-[15px] font-medium leading-snug">
                        {campusName(sample.campusId)} · {sample.buildingName} ·{' '}
                        {sample.areaName}
                      </p>
                      <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                        {TYPE_PLAIN[sample.type]}
                        {sample.reason ? ` · 原因：${sample.reason}` : ''}
                      </p>
                      <p className="mt-1 text-[12px] text-muted-foreground">
                        {SOURCE_TEXT[sample.source]} · 事件编号 {sample.eventId} ·{' '}
                        <span className="tnum">{formatDateTime(sample.createdAt)}</span>
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <Button asChild variant="outline" size="sm" className="h-9 text-[13px]">
                        <Link to={`/alerts/${sample.eventId}`}>
                          <Eye className="size-3.5" />
                          看事件
                        </Link>
                      </Button>
                      {sample.status !== 'in_dataset' ? (
                        <Button
                          size="sm"
                          className="h-9 text-[13px]"
                          onClick={() => updateStatus(sample, 'in_dataset')}
                        >
                          <CheckCircle2 className="size-3.5" />
                          入评测集
                        </Button>
                      ) : null}
                      {sample.status !== 'excluded' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-9 text-[13px]"
                          onClick={() => updateStatus(sample, 'excluded')}
                        >
                          <XCircle className="size-3.5" />
                          不采用
                        </Button>
                      ) : null}
                      {sample.status !== 'pending' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 text-[13px]"
                          onClick={() => updateStatus(sample, 'pending')}
                        >
                          <RotateCcw className="size-3.5" />
                          恢复待复核
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="数据飞轮"
        subtitle="参考标注队列与 bad-case 管理平台的做法，先把本地闭环跑通"
        bodyClassName="p-4"
      >
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ['1', '现场确认 / 误报', '真实告警闭环或标记误报，系统自动留样本'],
            ['2', '复核样本队列', '负责人判断样本结论与原因是否可信'],
            ['3', '入评测集', '把确认过的样本收进评测集，不采用的排除'],
            ['4', '导出 JSON', '交给模型评测与阈值调整；当前只在本机下载'],
          ].map(([step, title, desc]) => (
            <li
              key={step}
              className="rounded-md border border-border bg-muted/20 px-3 py-2.5"
            >
              <p className="flex items-center gap-2 text-[13px] font-medium">
                <span className="flex size-5 items-center justify-center rounded-sm border border-primary/30 bg-primary/10 text-[11px] text-primary tnum">
                  {step}
                </span>
                {title}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">
                {desc}
              </p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
          边界说明：样本与导出文件仅存在本机浏览器 / 本机下载，不调用外部模型、不上传标注平台；接入真实数据前请先补齐授权与脱敏流程。
        </p>
      </Panel>
    </div>
  );
};

export default SamplesTab;
