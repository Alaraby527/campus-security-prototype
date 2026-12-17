import type React from 'react';
import {
  ClipboardList,
  FileText,
  MapPin,
  MessageCircle,
  Sun,
  UserRound,
} from 'lucide-react';

import type { Role } from '@/store/types';

export type AgentTab = 'today' | 'chat' | 'tasks' | 'campuses' | 'reports' | 'me';
export type TabIcon = React.ComponentType<{ className?: string }>;

export const ALL_TABS: {
  id: AgentTab;
  label: string;
  title: string;
  subtitle: string;
  icon: TabIcon;
}[] = [
  {
    id: 'today',
    label: '今天',
    title: '今天',
    subtitle: '助手主动提醒你',
    icon: Sun,
  },
  {
    id: 'chat',
    label: '问助手',
    title: '问助手',
    subtitle: '有需要再开口，平时由助手先提醒你',
    icon: MessageCircle,
  },
  {
    id: 'tasks',
    label: '待办',
    title: '待办',
    subtitle: '现在要做的活都在这',
    icon: ClipboardList,
  },
  {
    id: 'campuses',
    label: '校区',
    title: '校区风险',
    subtitle: '跨校区异常和薄弱点',
    icon: MapPin,
  },
  {
    id: 'reports',
    label: '报告',
    title: '报告草稿',
    subtitle: '按当前数据实时生成，审核后再转发',
    icon: FileText,
  },
  {
    id: 'me',
    label: '我的',
    title: '我的',
    subtitle: '账号与演示设置',
    icon: UserRound,
  },
];

/** 底栏入口：/agent 与 /mobile 任务页共用同一份，保证各角色看到的底栏一致 */
export const bottomTabIdsFor = (role: Role): AgentTab[] =>
  role === 'patrol'
    ? ['today', 'tasks', 'me']
    : role === 'ops'
      ? ['today', 'campuses', 'reports', 'me']
      : ['today', 'tasks', 'reports', 'me'];

export const bottomTabsFor = (
  role: Role,
): { id: AgentTab; label: string; icon: TabIcon }[] =>
  bottomTabIdsFor(role).map((id) => {
    const meta = ALL_TABS.find((item) => item.id === id) ?? ALL_TABS[0];
    return {
      id,
      label: id === 'tasks' ? (role === 'patrol' ? '待办' : '告警') : meta.label,
      icon: meta.icon,
    };
  });

