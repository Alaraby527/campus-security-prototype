import React from 'react';
import { FileText, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { EmptyState, Panel } from '@/components/security/page-header';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { SafetyReport } from '@/store/types';
import {
  buildCampusSuggestions,
  formatDay,
  formatDuration,
  formatPercent,
  type CampusStat,
} from './metrics';

interface ReportPanelProps {
  className?: string;
  reports: SafetyReport[];
  stats: CampusStat[];
  openReportId: string | null;
  onOpen: (reportId: string) => void;
  onClose: () => void;
  onGenerate: () => void;
}

const campusNameOf = (stats: CampusStat[], campusId?: string): string => {
  if (!campusId || campusId === 'all') return '全部校区';
  return (
    stats.find((stat) => stat.campusId === campusId)?.shortName ?? '全部校区'
  );
};

export const ReportPanel: React.FC<ReportPanelProps> = ({
  className,
  reports,
  stats,
  openReportId,
  onOpen,
  onClose,
  onGenerate,
}) => {
  const openReport: SafetyReport | null =
    reports.find((report) => report.id === openReportId) ?? null;
  const suggestions: string[] = buildCampusSuggestions(stats);

  return (
    <Panel
      className={className}
      bodyClassName="min-h-0 overflow-y-auto"
      title="月度服务报告"
      subtitle="由事件、设备与处置数据自动生成，可直接用于客户交付"
      extra={
        <Button size="sm" variant="outline" onClick={onGenerate}>
          <FileText className="size-3.5" />
          生成本月服务报告
        </Button>
      }
    >
      {reports.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-4" />}
          title="本月暂无服务报告"
          description="生成后可直接查看两校区告警、响应与闭环指标，并作为客户交付材料。"
          action={
            <Button size="sm" onClick={onGenerate}>
              生成本月服务报告
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border">
          {reports.map((report) => (
            <li key={report.id} className="px-3 py-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-[13px] font-medium">
                      {report.title}
                    </h3>
                    <span className="rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                      月度
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground tnum">
                    {report.period} · {campusNameOf(stats, report.campusId)} ·
                    生成于 {formatDay(report.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onOpen(report.id)}
                  aria-label={`查看报告内容：${report.title}`}
                >
                  查看报告内容
                </Button>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-muted-foreground">
                {report.summary}
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {report.highlights.slice(0, 2).map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-[11.5px] leading-relaxed"
                  >
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/70" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={openReport !== null}
        onOpenChange={(next: boolean) => {
          if (!next) onClose();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-[18px]">
              {openReport?.title ?? '服务报告'}
            </DialogTitle>
            <DialogDescription className="text-[11px] tnum">
              {openReport
                ? `${openReport.period} · ${campusNameOf(stats, openReport.campusId)} · 生成于 ${formatDay(openReport.createdAt)}`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1">
            <p className="rounded-md border border-border bg-muted/20 p-3 text-[13px] leading-relaxed">
              {openReport?.summary}
            </p>

            <section>
              <h4 className="text-[12px] font-medium text-muted-foreground">
                各校区关键指标
              </h4>
              <div className="mt-2 overflow-x-auto rounded-md border border-border">
                <table className="w-full min-w-[420px] border-collapse">
                  <thead className="bg-muted/30">
                    <tr>
                      <th className="px-3 py-2 text-left text-[11px] font-medium text-muted-foreground">
                        校区
                      </th>
                      <th className="px-3 py-2 text-right text-[11px] font-medium text-muted-foreground">
                        告警数
                      </th>
                      <th className="px-3 py-2 text-right text-[11px] font-medium text-muted-foreground">
                        平均响应
                      </th>
                      <th className="px-3 py-2 text-right text-[11px] font-medium text-muted-foreground">
                        闭环率
                      </th>
                      <th className="px-3 py-2 text-right text-[11px] font-medium text-muted-foreground">
                        误报率
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.map((stat) => (
                      <tr
                        key={stat.campusId}
                        className="border-t border-border text-[13px]"
                      >
                        <td className="px-3 py-2">{stat.shortName}</td>
                        <td className="px-3 py-2 text-right tnum">
                          {stat.total}
                        </td>
                        <td className="px-3 py-2 text-right tnum">
                          {formatDuration(stat.avgResponse)}
                        </td>
                        <td className="px-3 py-2 text-right tnum">
                          {formatPercent(stat.closeRate)}
                        </td>
                        <td className="px-3 py-2 text-right tnum">
                          {formatPercent(stat.falseAlarmRate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section>
              <h4 className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
                <Sparkles className="size-3.5" />
                运营建议
              </h4>
              <ul className="mt-2 space-y-1.5">
                {suggestions.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-[13px] leading-relaxed"
                  >
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-status-l2" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h4 className="text-[12px] font-medium text-muted-foreground">
                报告要点
              </h4>
              <ul className="mt-2 space-y-1.5">
                {(openReport?.highlights ?? []).map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-[13px] leading-relaxed"
                  >
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/70" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </DialogContent>
      </Dialog>
    </Panel>
  );
};
