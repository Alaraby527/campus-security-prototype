import React from 'react';
import { Info } from 'lucide-react';

import { Panel } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';
import { ROLE_HOME_HINT, ROLE_LABELS } from '@/store/labels';
import type { Campus } from '@/store/types';

export const UsersTab: React.FC = () => {
  const { users, campuses, state } = useAppStore();

  const campusName = (campusId: string): string =>
    campuses.find((campus: Campus) => campus.id === campusId)?.shortName ??
    '全部校区';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-[11px] text-muted-foreground">
        <Info className="size-3.5 shrink-0 text-primary" />
        <span>
          {users.length} 个演示账号均可登录，密码统一为
          <span className="mx-1 rounded-sm border border-border bg-muted px-1.5 py-0.5 text-foreground tnum">
            123456
          </span>
          ；顶栏头像菜单可随时切换身份，切换为巡检保安时进入移动端任务界面。
        </span>
      </div>

      <Panel
        title="用户与角色"
        subtitle="角色决定可访问的功能与可执行的处置动作"
        extra={
          <span className="text-[11px] text-muted-foreground tnum">
            {users.length} 个账号
          </span>
        }
      >
        <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)_minmax(0,1.15fr)_110px_86px] gap-3 border-b border-border bg-muted/20 px-4 py-2 text-[12px] text-muted-foreground md:grid">
          <span>姓名</span>
          <span>账号</span>
          <span>角色与职责</span>
          <span>所属校区</span>
          <span>可用状态</span>
        </div>
        <div className="divide-y divide-border">
          {users.map((user) => (
            <div
              key={user.id}
              className="grid gap-2 px-4 py-3 transition-colors hover:bg-accent/40 md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)_minmax(0,1.15fr)_110px_86px] md:items-center md:gap-3"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[11px] font-medium text-primary">
                  {user.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium">
                      {user.name}
                    </span>
                    {state.currentUserId === user.id ? (
                      <span className="rounded-sm border border-primary/35 bg-primary/10 px-1 py-0.5 text-[10px] text-primary">
                        当前登录
                      </span>
                    ) : null}
                  </div>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {user.title}
                  </p>
                </div>
              </div>
              <div className="text-[11px] text-muted-foreground tnum">
                {user.username}
              </div>
              <div className="min-w-0">
                <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 text-[11px] text-foreground">
                  {ROLE_LABELS[user.role]}
                </span>
                <p className="mt-1 truncate text-[10px] text-muted-foreground">
                  {ROLE_HOME_HINT[user.role]}
                </p>
              </div>
              <div className="text-[11px] text-muted-foreground">
                {campusName(user.campusId)}
              </div>
              <div>
                <span className="inline-flex items-center gap-1 rounded-sm border border-status-online/35 bg-status-online/10 px-1.5 py-0.5 text-[11px] text-status-online">
                  <span className="h-1.5 w-1.5 rounded-full bg-status-online" />
                  可用
                </span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};
