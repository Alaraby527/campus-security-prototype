import React from 'react';
import { Info } from 'lucide-react';
import { toast } from 'sonner';

import { Panel } from '@/components/security/page-header';
import { Checkbox } from '@/components/ui/checkbox';
import { useAppStore } from '@/store/app-store';
import { ROLE_HOME_HINT, ROLE_LABELS } from '@/store/labels';
import type { Campus, RolePerms } from '@/store/types';

const PERM_ROWS: { key: keyof RolePerms; title: string; desc: string }[] = [
  {
    key: 'safetyEscalate',
    title: '学校安全负责人可升级督办',
    desc: '开启后，周敏（学校安全负责人）可把本校进行中的事件升级督办给区域安全负责人，并写入事件时间线。',
  },
  {
    key: 'opsCrossCampus',
    title: '区域安全负责人可查看所有学校',
    desc: '开启后，罗立成（区域安全负责人）可在地图上查看全部学校与校区；关闭后仅查看东校区。学校安全负责人始终只能查看本校（明德实验学校）。',
  },
];

export const UsersTab: React.FC = () => {
  const { users, campuses, state, updatePerms } = useAppStore();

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
          ；顶栏头像菜单可随时切换身份，体验不同角色视图。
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

      <Panel
        title="角色权限"
        subtitle="按角色控制升级督办与跨校区权限，修改立即生效（仅区域安全负责人可编辑）"
        extra={
          <span className="text-[11px] text-muted-foreground">
            保存在本机演示数据
          </span>
        }
      >
        <div className="divide-y divide-border">
          {PERM_ROWS.map((row) => {
            const checked = state.perms[row.key];
            return (
              <div
                key={row.key}
                className="flex items-start justify-between gap-4 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-medium">{row.title}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                    {row.desc}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={
                      checked
                        ? 'text-[11px] text-primary'
                        : 'text-[11px] text-muted-foreground'
                    }
                  >
                    {checked ? '已开启' : '已关闭'}
                  </span>
                  <Checkbox
                    checked={checked}
                    aria-label={row.title}
                    onCheckedChange={() => {
                      const next = !checked;
                      updatePerms({ [row.key]: next });
                      toast.success(next ? '权限已开启' : '权限已关闭', {
                        description: row.title,
                      });
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <p className="border-t border-border px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
          数据权限：区域安全负责人可查看全部学校（明德实验学校东 / 西校区、启明中学）；学校安全负责人仅可查看本校（明德实验学校及所属校区）；保安仅可查看本人所属校区。越权访问页面会看到「403 · 无权访问」提示并可回到角色首页。
        </p>
      </Panel>
    </div>
  );
};
