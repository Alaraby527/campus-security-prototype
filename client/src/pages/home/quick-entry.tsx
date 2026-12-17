import React from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Cctv,
  FileText,
  ShieldCheck,
  Siren,
  Sparkles,
} from 'lucide-react';

import { Panel } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';
import type { Role } from '@/store/types';

interface QuickEntry {
  to: string;
  label: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}

const ENTRIES: Record<Role, QuickEntry[]> = {
  duty: [
    { to: '/monitor', label: '实时监控', hint: '监视墙 / 点位', icon: Cctv },
    { to: '/alerts', label: '告警中心', hint: '接警 / 派单', icon: Siren },
    { to: '/assistant', label: '智能助手', hint: 'AI 处置建议', icon: Sparkles },
  ],
  safety: [
    { to: '/prevention', label: '预防中心', hint: '风险 / 演练 / 预案', icon: ShieldCheck },
    {
      to: '/prevention?tab=reports',
      label: '安全报告',
      hint: '周报 / 月报 / 复盘',
      icon: FileText,
    },
    { to: '/alerts', label: '告警中心', hint: '事件复盘', icon: Siren },
    { to: '/assistant', label: '智能助手', hint: 'AI 分析建议', icon: Sparkles },
  ],
  ops: [
    { to: '/operations', label: '多校区运营', hint: '校区对比 / 时效', icon: Building2 },
    { to: '/devices', label: '设备管理', hint: '在线率 / 工单', icon: Cctv },
    {
      to: '/prevention?tab=reports',
      label: '安全报告',
      hint: '月度服务报告',
      icon: FileText,
    },
    { to: '/assistant', label: '智能助手', hint: 'AI 运营分析', icon: Sparkles },
  ],
  patrol: [],
};

export const QuickEntryPanel: React.FC = () => {
  const { currentUser } = useAppStore();
  const entries = ENTRIES[currentUser?.role ?? 'duty'];

  return (
    <Panel title="快捷入口" subtitle="当前角色常用模块">
      <div className="grid grid-cols-2 gap-2 p-4" data-ai-section-type="card-menu">
        {entries.map((entry) => (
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
      </div>
    </Panel>
  );
};
