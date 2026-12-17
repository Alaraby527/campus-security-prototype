import React from 'react';
import { Link } from 'react-router-dom';
import {
  Cctv,
  FileText,
  ShieldCheck,
  Siren,
  Sparkles,
} from 'lucide-react';

import { Panel } from '@/components/security/page-header';

interface QuickEntry {
  to: string;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}

const ENTRIES: QuickEntry[] = [
  { to: '/monitor', label: '实时监控', hint: '监视墙 / 点位', icon: Cctv },
  { to: '/alerts', label: '告警中心', hint: '接警 / 派单', icon: Siren },
  { to: '/prevention', label: '预防中心', hint: '预案 / 演练', icon: ShieldCheck },
  { to: '/assistant', label: '智能助手', hint: 'AI 处置建议', icon: Sparkles },
  {
    to: '/prevention?tab=reports',
    label: '安全报告',
    hint: '周报 / 月报',
    icon: FileText,
  },
];

export const QuickEntryPanel: React.FC = () => (
  <Panel title="快捷入口" subtitle="值守常用模块">
    <div className="grid grid-cols-2 gap-2 p-4" data-ai-section-type="card-menu">
      {ENTRIES.map((entry) => (
        <Link
          key={entry.to}
          to={entry.to}
          className="flex flex-col gap-2 rounded-md border border-border bg-background/30 p-3 transition-colors hover:border-primary/40 hover:bg-primary/[0.06]"
        >
          <entry.icon className="size-4 text-primary" />
          <span>
            <span className="block text-[12px] font-medium">{entry.label}</span>
            <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
              {entry.hint}
            </span>
          </span>
        </Link>
      ))}
      <Link
        to="/mobile"
        className="flex items-center justify-between gap-2 rounded-md border border-border bg-background/30 px-3 py-2 transition-colors hover:border-primary/40 hover:bg-primary/[0.06]"
      >
        <span className="text-[12px] font-medium">巡检移动端</span>
        <span className="text-[10px] text-muted-foreground">接单 / 到场</span>
      </Link>
    </div>
  </Panel>
);
