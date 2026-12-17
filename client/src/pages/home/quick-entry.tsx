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
  safety: [
    { to: '/map', label: '校园地图', hint: '点位 / 设备 / 保安', icon: Building2 },
    { to: '/monitor', label: '实时监控', hint: '看摄像头画面', icon: Cctv },
    { to: '/alerts', label: '告警中心', hint: '确认 / 派单 / 消警', icon: Siren },
    { to: '/prevention', label: '预防中心', hint: '风险 / 演练 / 预案', icon: ShieldCheck },
    { to: '/attendance', label: '在岗与巡逻', hint: '在岗复核 / 排班轨迹', icon: ShieldCheck },
    { to: '/assistant', label: '智能助手', hint: '不会处理就问它', icon: Sparkles },
  ],
  ops: [
    { to: '/operations', label: '多校区运营', hint: '校区对比 / 时效', icon: Building2 },
    { to: '/map', label: '校园地图', hint: '两校区态势总览', icon: Building2 },
    { to: '/devices', label: '设备管理', hint: '在线率 / 工单', icon: Cctv },
    {
      to: '/prevention?tab=reports',
      label: '安全报告',
      hint: '月度服务报告',
      icon: FileText,
    },
    { to: '/alerts', label: '告警中心', hint: '跨校区督办', icon: Siren },
    { to: '/assistant', label: '智能助手', hint: 'AI 运营分析', icon: Sparkles },
  ],
  patrol: [],
};

export const QuickEntryPanel: React.FC = () => {
  const { currentUser } = useAppStore();
  const entries = ENTRIES[currentUser?.role ?? 'safety'];

  return (
    <Panel title="常用功能" subtitle="点一下就能去">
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
