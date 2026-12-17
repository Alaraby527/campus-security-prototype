import React, { useMemo, useState } from 'react';
import { FileText, Inbox, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { EmptyState, Panel } from '@/components/security/page-header';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { SafetyReport } from '@/store/types';

import { formatDateTime } from './risk';

const REPORT_TYPE_LABELS: Record<SafetyReport['type'], string> = {
  weekly: '周报',
  monthly: '月报',
  drill: '演练复盘',
  event: '事件报告',
};

const REPORT_TYPE_STYLES: Record<SafetyReport['type'], string> = {
  weekly: 'border-primary/40 bg-primary/10 text-primary',
  monthly: 'border-info/40 bg-info/10 text-info',
  drill: 'border-status-l2/40 bg-status-l2/10 text-status-l2',
  event: 'border-status-l3/40 bg-status-l3/12 text-status-l3',
};

const CREATE_LABELS: Record<'weekly' | 'monthly' | 'drill', string> = {
  weekly: '周报',
  monthly: '月报',
  drill: '演练复盘报告',
};

const ReportsTab: React.FC = () => {
  const { state, campuses, createReport } = useAppStore();
  const { reports, activeCampusId } = state;
  const [openReportIds, setOpenReportIds] = useState<string[]>([]);

  const sortedReports = useMemo(
    () =>
      reports
        .filter(
          (report) =>
            activeCampusId === 'all' ||
            report.campusId === activeCampusId ||
            !report.campusId,
        )
        .slice()
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [reports, activeCampusId],
  );

  const campusName = (campusId?: string): string => {
    if (!campusId || campusId === 'all') return '全部校区';
    return campuses.find((campus) => campus.id === campusId)?.shortName ?? '全部校区';
  };

  const handleCreate = (type: 'weekly' | 'monthly' | 'drill'): void => {
    const id = createReport(type);
    setOpenReportIds((prev) => [id, ...prev.filter((item) => item !== id)]);
    toast.success(`${CREATE_LABELS[type]}已生成`, {
      description: `报告编号 ${id}，已插入列表顶部并展开，统计口径为当前校区真实告警数据`,
    });
  };

  return (
    <div className="space-y-4">
      <Panel
        title="安全报告"
        subtitle="周报、月报与演练复盘基于当前校区的真实告警、任务与设备数据生成"
        extra={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => handleCreate('weekly')}>
              <FileText className="size-3.5" />
              生成周报
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleCreate('monthly')}>
              生成月报
            </Button>
            <Button variant="outline" size="sm" onClick={() => handleCreate('drill')}>
              演练复盘
            </Button>
          </div>
        }
        bodyClassName="p-0"
      >
        {sortedReports.length === 0 ? (
          <EmptyState
            title="还没有安全报告"
            description="点击上方「生成周报」即可按当前校区数据生成第一份报告，报告会沉淀在列表中。"
            icon={<Inbox className="size-4" />}
            action={
              <Button size="sm" onClick={() => handleCreate('weekly')}>
                生成周报
              </Button>
            }
          />
        ) : (
          <Accordion
            type="multiple"
            value={openReportIds}
            onValueChange={setOpenReportIds}
            className="divide-y divide-border"
          >
            {sortedReports.map((report) => (
              <AccordionItem
                key={report.id}
                value={report.id}
                className="px-4 transition-colors duration-150 hover:bg-accent/20"
              >
                <AccordionTrigger className="py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium',
                          REPORT_TYPE_STYLES[report.type],
                        )}
                      >
                        {REPORT_TYPE_LABELS[report.type]}
                      </span>
                      <span className="truncate text-[13px] font-medium">
                        {report.title}
                      </span>
                      <span className="ml-auto flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground tnum">
                        <span>{campusName(report.campusId)}</span>
                        <span>{report.period}</span>
                        <span>{formatDateTime(report.createdAt)}</span>
                      </span>
                    </div>
                    <p className="mt-1 text-left text-[12px] leading-relaxed text-muted-foreground">
                      {report.summary}
                    </p>
                  </div>
                </AccordionTrigger>
                <AccordionContent>
                  <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <Sparkles className="size-3.5" />
                    要点
                  </p>
                  <ul className="mt-1.5 space-y-1.5">
                    {report.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex gap-2 rounded-sm border border-border bg-background/40 px-2.5 py-1.5 text-[12px] leading-relaxed"
                      >
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </Panel>
    </div>
  );
};

export default ReportsTab;
