import React from 'react';
import { useNavigate } from 'react-router-dom';

import { bottomTabsFor, type AgentTab } from '@/lib/agent-tabs';
import { cn } from '@/lib/utils';
import type { Role } from '@/store/types';

interface MobileBottomNavProps {
  role: Role;
  /** 当前高亮的入口 */
  active: AgentTab;
  /** 各入口角标数 */
  badges?: Partial<Record<AgentTab, number>>;
  /** 在 /agent 页内切换时传入；不传则跳转到 /agent 对应页签 */
  onSelect?: (tab: AgentTab) => void;
}

/**
 * 手机端唯一底栏：个人助手、巡检任务页等所有手机全屏页面共用，
 * 保证同一角色在任何页面看到的底部入口完全一致（保安 3 个，其他角色 4 个）。
 */
export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  role,
  active,
  badges = {},
  onSelect,
}) => {
  const navigate = useNavigate();
  const items = bottomTabsFor(role);
  const isPatrol = role === 'patrol';
  return (
    <nav
      className={cn(
        'grid shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]',
        items.length === 3 ? 'grid-cols-3' : 'grid-cols-4',
      )}
    >
      {items.map((item) => {
        const Icon = item.icon;
        const current = item.id === active;
        const badge = badges[item.id] ?? 0;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              if (onSelect) onSelect(item.id);
              else navigate(item.id === 'today' ? '/agent' : `/agent?tab=${item.id}`);
            }}
            aria-current={current ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center gap-1 transition-colors',
              isPatrol ? 'py-3.5' : 'py-2.5',
              current ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <Icon className={isPatrol ? 'size-6' : 'size-5'} />
            <span className={cn('font-medium', isPatrol ? 'text-[15px]' : 'text-[11px]')}>
              {item.label}
            </span>
            {badge > 0 ? (
              <span className="absolute right-[calc(50%-20px)] top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-status-l3 px-1 text-[10px] font-medium text-primary-foreground tnum">
                {badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
};
