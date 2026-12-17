import React from 'react';
import { ClipboardList, FileText, MapPin, Sun, UserRound } from 'lucide-react';

import { cn } from '@/lib/utils';

export type MobileTabId =
  | 'today'
  | 'chat'
  | 'tasks'
  | 'campuses'
  | 'reports'
  | 'memories'
  | 'me';

export interface MobileTabItem {
  id: MobileTabId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

/** 移动端底部导航：所有移动页面共用同一套角色入口，保证跨页面一致。 */
export const MOBILE_BOTTOM_TABS: Record<'patrol' | 'ops' | 'safety', MobileTabItem[]> = {
  patrol: [
    { id: 'today', label: '今天', icon: Sun },
    { id: 'tasks', label: '待办', icon: ClipboardList },
    { id: 'me', label: '我的', icon: UserRound },
  ],
  ops: [
    { id: 'today', label: '今天', icon: Sun },
    { id: 'campuses', label: '校区', icon: MapPin },
    { id: 'reports', label: '报告', icon: FileText },
    { id: 'me', label: '我的', icon: UserRound },
  ],
  safety: [
    { id: 'today', label: '今天', icon: Sun },
    { id: 'tasks', label: '告警', icon: ClipboardList },
    { id: 'reports', label: '报告', icon: FileText },
    { id: 'me', label: '我的', icon: UserRound },
  ],
};

export const mobileBottomTabsOf = (role: string): MobileTabItem[] =>
  MOBILE_BOTTOM_TABS[role === 'patrol' || role === 'ops' ? role : 'safety'];

interface MobileTabBarProps {
  items: (MobileTabItem & { badge?: number })[];
  activeId?: MobileTabId | '';
  onSelect: (id: MobileTabId) => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({ items, activeId, onSelect }) => (
  <nav className="shrink-0 border-t border-[#0f1f2e14] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] pt-2">
    <div className={cn('grid', items.length <= 3 ? 'grid-cols-3' : 'grid-cols-4')}>
      {items.map((item) => {
        const Icon = item.icon;
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center gap-1 pt-0.5 transition-colors',
              active ? 'font-semibold text-[#124A86]' : 'font-medium text-[#8494A3]',
            )}
          >
            <Icon className="size-[22px]" strokeWidth={active ? 1.9 : 1.7} />
            <span className="text-[11px] leading-none">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span className="tnum absolute -top-[3px] left-[calc(50%+5px)] flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D2452A] px-1 text-[10px] font-bold leading-none text-white">
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
    <div className="mx-auto mb-2 mt-2 h-[5px] w-[134px] rounded-full bg-[#10202F]/90" />
  </nav>
);