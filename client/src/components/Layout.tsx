import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BellRing,
  Bot,
  ChevronLeft,
  Building2,
  Cctv,
  ChevronDown,
  FileText,
  ClipboardList,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  MonitorPlay,
  Settings2,
  Shield,
  ShieldCheck,
  Siren,
  ShieldPlus,
  Smartphone,
  Sparkles,
  Zap,
  LogOut,
  UserRound,
  Radio,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MobileBottomNav } from '@/components/mobile-bottom-nav';
import { MobileDemoShell } from '@/components/mobile-demo-shell';
import { SimulationDialog } from '@/components/simulation-dialog';
import { LevelBadge } from '@/components/security/badges';
import { useNow } from '@/hooks/use-now';
import { canAccess, ROLE_HOME } from '@/lib/role-access';
import { isEmbeddedFrame, useViewMode } from '@/lib/view-mode';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import { COMPANY_NAME } from '@/store/demo-data';
import { ROLE_HOME_PATH, ROLE_LABELS } from '@/store/labels';

interface NavItem {
  to: string;
  label: string;
  icon: React.FC<{ className?: string }>;
  badge?: number;
  end?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const formatClock = (ms: number) => {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const SidebarBody: React.FC<{ onNavigate?: () => void }> = ({ onNavigate }) => {
  const { metrics, currentUser, state } = useAppStore();
  const role = currentUser?.role ?? 'safety';
  const attendanceBadge = (state.guardReminders ?? []).filter((item) =>
    ['reminded', 'appealed', 'escalated_l1', 'escalated_l2'].includes(item.status),
  ).length;
  const groups: NavGroup[] = useMemo(() => {
    if (role === 'patrol') {
      return [
        {
          label: '一线执勤',
          items: [
            { to: '/mobile', label: '我的巡检任务', icon: ClipboardList, end: true },
            { to: '/agent', label: '个人助手', icon: Bot },
            { to: '/map', label: '校园地图', icon: MapIcon },
          ],
        },
      ];
    }
    if (role === 'ops') {
      return [
        {
          label: '区域运营',
          items: [
            { to: '/operations', label: '多校区运营', icon: Building2 },
            { to: '/map', label: '校园地图', icon: MapIcon },
            { to: '/devices', label: '设备管理', icon: Cctv },
            {
              to: '/attendance',
              label: '在岗与巡逻',
              icon: ShieldCheck,
              badge: attendanceBadge || undefined,
            },
            {
              to: '/prevention?tab=reports',
              label: '安全报告',
              icon: FileText,
            },
            {
              to: '/alerts',
              label: '告警中心',
              icon: Siren,
              badge: metrics.pendingCount,
            },
            { to: '/assistant', label: '智能问答', icon: Sparkles },
            { to: '/agent', label: '个人助手', icon: Bot },
          ],
        },
        {
          label: '系统',
          items: [{ to: '/settings', label: '系统管理', icon: Settings2 }],
        },
      ];
    }
    return [
      {
        label: '校园安全',
        items: [
          { to: '/', label: '校园安全工作台', icon: LayoutDashboard, end: true },
          { to: '/map', label: '校园地图', icon: MapIcon },
          { to: '/monitor', label: '实时监控', icon: MonitorPlay },
          {
            to: '/alerts',
            label: '告警中心',
            icon: Siren,
            badge: metrics.pendingCount,
          },
          {
            to: '/attendance',
            label: '在岗与巡逻',
            icon: ShieldCheck,
            badge: attendanceBadge || undefined,
          },
          { to: '/prevention', label: '预防中心', icon: ShieldPlus },
        ],
      },
      {
        label: '协同与配置',
        items: [
          { to: '/assistant', label: '智能问答', icon: Sparkles },
          { to: '/agent', label: '个人助手', icon: Bot },
          {
            to: '/settings?tab=thresholds',
            label: '阈值与通知',
            icon: Settings2,
          },
        ],
      },
    ];
  }, [attendanceBadge, metrics.pendingCount, role]);

  const pendingText = `${metrics.pendingConfirmCount}`;
  const dutyStatus =
    currentUser?.role === 'patrol'
      ? '在岗执勤'
      : currentUser?.role === 'safety'
        ? '校级负责人在线'
        : '区域负责人在线';

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex items-center gap-2.5 border-b border-sidebar-border px-4 py-4">
        <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-info text-white shadow-sm">
          <Shield className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold leading-tight">
            校园安防智能预警平台
          </p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
            {COMPANY_NAME} · 明德实验学校
          </p>
          <span className="mt-1 inline-flex items-center gap-1 rounded-sm bg-primary/[0.08] px-1.5 py-0.5 text-[10px] font-medium text-primary">
            {ROLE_LABELS[role]}视图
          </span>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {groups.map((group) => (
          <div key={group.label} className="mb-3">
            <p className="px-2 pb-1.5 text-[10px] font-medium tracking-[0.16em] text-muted-foreground/70">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex items-center gap-2.5 rounded-md px-2 py-2 text-[13px] transition-colors',
                        isActive
                          ? 'bg-gradient-to-r from-sidebar-accent to-sidebar-accent/40 font-medium text-primary shadow-xs'
                          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-foreground',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={cn(
                            'absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-r bg-primary transition-opacity',
                            isActive ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                        <item.icon className="size-4 shrink-0" />
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge ? (
                          <span className="rounded-sm bg-status-pending/15 px-1.5 text-[10px] text-status-pending tnum">
                            {item.badge}
                          </span>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border px-3 py-3">
        <div className="rounded-xl border border-primary/15 bg-gradient-to-br from-primary/[0.06] to-info/[0.05] p-2.5">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-status-online opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-status-online" />
            </span>
            <span className="text-muted-foreground">{dutyStatus}</span>
            <span className="ml-auto text-muted-foreground tnum">{pendingText} 待确认</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground/70">
            <span className="truncate">{currentUser?.roleLabel ?? ROLE_LABELS.safety}</span>
            <span className="tnum">v1.4.0</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const NAV_TITLES: { match: (path: string) => boolean; title: string }[] = [
  { match: (path) => path === '/', title: '校园安全工作台' },
  { match: (path) => path.startsWith('/map'), title: '校园地图' },
  { match: (path) => path.startsWith('/monitor'), title: '实时监控' },
  { match: (path) => path.startsWith('/alerts/'), title: '事件详情' },
  { match: (path) => path.startsWith('/alerts'), title: '告警中心' },
  { match: (path) => path.startsWith('/prevention'), title: '预防中心' },
  { match: (path) => path.startsWith('/attendance'), title: '在岗与巡逻' },
  { match: (path) => path.startsWith('/devices'), title: '设备管理' },
  { match: (path) => path.startsWith('/assistant'), title: '智能问答' },
  { match: (path) => path.startsWith('/operations'), title: '多校区运营' },
  { match: (path) => path.startsWith('/settings'), title: '系统管理' },
  { match: (path) => path.startsWith('/mobile'), title: '我的巡检任务' },
  { match: (path) => path.startsWith('/agent'), title: '个人助手' },
];

export const Layout: React.FC = () => {
  const {
    currentUser,
    activeCampus,
    state,
    visibleEvents,
    metrics,
    campuses,
    logout,
    switchUser,
    setActiveCampus,
    escalateEvent,
    users,
    bridgeStatus,
  } = useAppStore();
  const location = useLocation();
  const navigate = useNavigate();
  const now = useNow(1000);
  const { setMode, isMobileMode, isShellHost } = useViewMode();
  const isEmbedded = isEmbeddedFrame();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [simOpen, setSimOpen] = useState(false);

  // 被嵌套在移动端画框里：响应外层“切换到 PC 看板”，把角色首页告诉外层
  useEffect(() => {
    if (!isEmbedded) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string } | null;
      if (data?.type === 'cs-switch-to-pc') {
        const path = currentUser ? ROLE_HOME[currentUser.role] : '/';
        window.parent.postMessage(
          { type: 'cs-switch-to-pc', path },
          window.location.origin,
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [currentUser, isEmbedded]);

  // 画框内路由同步给外层地址栏，刷新后仍停在同一页
  useEffect(() => {
    if (!isEmbedded) return;
    if (location.pathname === '/' || location.pathname === '/operations') return;
    window.parent.postMessage(
      { type: 'cs-mobile-route', path: location.pathname + location.search },
      window.location.origin,
    );
  }, [isEmbedded, location.pathname, location.search]);

  const pendingEvents = useMemo(
    () =>
      visibleEvents
        .filter((event) => event.status === 'pending' || event.status === 'observing')
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [visibleEvents],
  );

  useEffect(() => {
    // 演示外壳只画手机框，超时升级只在画框内的应用里跑，避免两份状态各自写入
    if (isShellHost) return;
    const limitMs = state.thresholds.escalateSeconds * 1000;
    state.events
      .filter(
        (event) =>
          event.status === 'pending' &&
          !event.escalatedAt &&
          // 演示种子事件不计时，避免一打开就全部“已超时”；模拟演示事件照常升级
          (!event.isDemo || Boolean(event.simulation)) &&
          now - new Date(event.createdAt).getTime() > limitMs,
      )
      .forEach((event) => escalateEvent(event.id));
  }, [now, state.events, state.thresholds.escalateSeconds, escalateEvent, isShellHost]);

  // 只在换页时回到顶部；同页内 ?focus= / ?tab= / 筛选变化不打断滚动位置
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (!currentUser) {
    if (isEmbedded) {
      // 画框内退出登录：让外层整页回到登录页，避免外壳仍停在旧账号
      window.parent.postMessage({ type: 'cs-switch-to-pc', path: '/login' }, window.location.origin);
    }
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  // 桌面浏览器上的移动端演示：外层只画手机框，真实移动页面在 430px 的 iframe 中运行
  if (isShellHost) {
    return <MobileDemoShell />;
  }

  if (isMobileMode) {
    if (
      location.pathname === '/' ||
      location.pathname === '/operations' ||
      !canAccess(currentUser.role, location.pathname)
    ) {
      return <Navigate to="/agent" replace />;
    }
  } else if (!canAccess(currentUser.role, location.pathname)) {
    return <Navigate to={ROLE_HOME[currentUser.role]} replace />;
  }

  // 手机布局下的个人助手与任务页自带底栏，全屏渲染
  if (
    isMobileMode &&
    (location.pathname === '/agent' || location.pathname === '/mobile')
  ) {
    return (
      <div className="h-[100svh] w-full overflow-hidden bg-background">
        <Outlet />
      </div>
    );
  }

  // 手机布局下的其它业务页（告警、地图、事件详情）：轻量顶栏 + 与助手相同的底栏，
  // 保证从任意入口点进来，底部入口都和「今天 / 待办 / 我的」保持一致
  if (isMobileMode) {
    const mobileActiveTab =
      location.pathname.startsWith('/alerts')
        ? currentUser.role === 'ops'
          ? 'campuses'
          : 'tasks'
        : 'today';
    return (
      <div className="flex h-[100svh] flex-col overflow-hidden bg-background">
        <header className="z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-3">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 px-2"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/agent'))}
          >
            <ChevronLeft className="size-4" /> 返回
          </Button>
          <p className="min-w-0 flex-1 truncate text-center text-[15px] font-medium">
            {NAV_TITLES.find((item) => item.match(location.pathname))?.title ?? '校园安防'}
          </p>
          <span className="w-[84px]" />
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <Outlet />
        </main>
        <MobileBottomNav role={currentUser.role} active={mobileActiveTab} />
      </div>
    );
  }

  const title =
    location.pathname === '/'
      ? '校园安全工作台'
      : location.pathname === '/settings' && currentUser.role === 'safety'
        ? '阈值与通知'
        : location.pathname === '/prevention' && currentUser.role === 'ops'
          ? '安全报告'
          : NAV_TITLES.find((item) => item.match(location.pathname))?.title ?? '校园安防';

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] border-r border-sidebar-border lg:block">
        <SidebarBody />
      </aside>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="left" className="w-[260px] p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>导航菜单</SheetTitle>
          </SheetHeader>
          <SidebarBody onNavigate={() => setSheetOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card/80 px-3 backdrop-blur-md sm:gap-3 sm:px-4 lg:px-6">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="打开导航菜单"
            onClick={() => setSheetOpen(true)}
          >
            <Menu />
          </Button>

          <div className="min-w-0 flex-1 lg:flex-none">
            <p className="flex min-w-0 items-center gap-1.5 truncate text-[14px] font-medium sm:text-[13px]">
              <span className="truncate">{title}</span>
              <span className="hidden shrink-0 rounded-sm bg-primary/[0.08] px-1.5 py-0.5 text-[10px] font-normal text-primary sm:inline-flex">
                {ROLE_LABELS[currentUser.role]}视图
              </span>
            </p>
            <p className="hidden text-[10px] text-muted-foreground sm:block">
              {activeCampus ? activeCampus.name : '全部校区'} · {title}
            </p>
          </div>

          <div className="ml-2 hidden items-center gap-1.5 rounded-md border border-primary/15 bg-primary/[0.05] px-2 py-1 text-[11px] text-muted-foreground tnum md:flex">
            <span className="h-1.5 w-1.5 rounded-full bg-status-online" />
            {formatClock(now)}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {bridgeStatus !== 'off' ? (
              <span
                className={cn(
                  'hidden items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] xl:inline-flex',
                  bridgeStatus === 'connected'
                    ? 'border-primary/30 text-primary'
                    : bridgeStatus === 'connecting'
                      ? 'border-border text-muted-foreground'
                      : 'border-status-l3/40 text-status-l3',
                )}
                title="识别服务（VITE_API_BASE）连接状态"
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    bridgeStatus === 'connected'
                      ? 'bg-status-online'
                      : bridgeStatus === 'connecting'
                        ? 'bg-muted-foreground'
                        : 'bg-status-offline',
                  )}
                />
                识别服务：
                {bridgeStatus === 'connected'
                  ? '已连接'
                  : bridgeStatus === 'connecting'
                    ? '连接中'
                    : '断开'}
              </span>
            ) : null}
            {currentUser.role === 'ops' && state.perms.opsCrossCampus ? (
              <Select value={state.activeCampusId} onValueChange={setActiveCampus}>
                <SelectTrigger
                  className="h-8 w-[108px] text-xs sm:w-[132px] xl:w-[168px]"
                  aria-label="切换校区"
                >
                  <SelectValue placeholder="选择校区" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部校区</SelectItem>
                  {campuses.map((campus) => (
                    <SelectItem key={campus.id} value={campus.id}>
                      {campus.shortName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span
                className="inline-flex h-8 max-w-[88px] shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-2 text-xs text-muted-foreground sm:max-w-none sm:px-2.5"
                title="数据权限：只能查看所属校区"
              >
                <span className="size-1.5 shrink-0 rounded-full bg-primary/70" />
                <span className="truncate">{activeCampus?.shortName ?? '本校区'}</span>
                <span className="hidden shrink-0 text-[11px] text-muted-foreground sm:inline">· 仅本校</span>
              </span>
            )}

            {currentUser.role === 'safety' || currentUser.role === 'ops' ? (
              <Button
                size="sm"
                variant="outline"
                className="hidden gap-1.5 xl:inline-flex"
                onClick={() => setSimOpen(true)}
              >
                <Zap className="size-3.5 text-status-l2" />
                模拟演示
              </Button>
            ) : null}

            {currentUser.role === 'safety' || currentUser.role === 'ops' ? (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative"
                  aria-label={`待确认告警 ${pendingEvents.length} 条`}
                >
                  <BellRing />
                  {pendingEvents.length ? (
                    <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-status-l3 text-[9px] font-medium text-white tnum">
                      {pendingEvents.length}
                    </span>
                  ) : null}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[320px] p-0">
                <div className="flex items-center justify-between border-b border-border px-3 py-2">
                  <p className="text-xs font-medium">待确认告警</p>
                  <Link
                    to="/alerts"
                    className="text-[11px] text-primary hover:underline"
                  >
                    全部告警
                  </Link>
                </div>
                <ul className="max-h-[280px] divide-y divide-border overflow-y-auto">
                  {pendingEvents.length === 0 ? (
                    <li className="px-3 py-6 text-center text-[11px] text-muted-foreground">
                      暂无待确认告警
                    </li>
                  ) : (
                    pendingEvents.slice(0, 5).map((event) => (
                      <li key={event.id}>
                        <Link
                          to={`/alerts?focus=${event.id}`}
                          className="block px-3 py-2.5 transition-colors hover:bg-accent"
                        >
                          <div className="flex items-center gap-2">
                            <LevelBadge level={event.level} compact />
                            <span className="truncate text-xs">
                              {event.buildingName} · {event.areaName}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[10px] text-muted-foreground">
                            {event.triggerReason}
                          </p>
                        </Link>
                      </li>
                    ))
                  )}
                </ul>
              </PopoverContent>
            </Popover>
            ) : null}

            <span className="mx-0.5 hidden h-5 w-px bg-border xl:block" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-md border border-transparent px-1.5 py-1 transition-colors hover:border-border hover:bg-accent"
                  aria-label="用户与角色菜单"
                >
                  <span className="flex size-7 items-center justify-center rounded-full bg-gradient-to-br from-primary to-info text-[11px] font-medium text-white shadow-xs">
                    {currentUser.name.slice(0, 1)}
                  </span>
                  <span className="hidden text-left xl:block">
                    <span className="block text-xs leading-tight">
                      {currentUser.name}
                    </span>
                    <span className="block text-[10px] leading-tight text-muted-foreground">
                      {currentUser.roleLabel}
                    </span>
                  </span>
                  <ChevronDown className="hidden size-3.5 text-muted-foreground xl:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-[248px]">
                <DropdownMenuLabel className="text-[10px] font-normal text-muted-foreground">
                  当前身份
                </DropdownMenuLabel>
                <div className="px-2 pb-2">
                  <p className="text-xs font-medium">{currentUser.name}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {currentUser.title}
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-[10px] font-normal text-muted-foreground">
                  切换角色（演示）
                </DropdownMenuLabel>
                {[
                  { id: 'u_patrol', label: '保安 · 李卫东' },
                  { id: 'u_safety', label: '学校安全负责人 · 周敏' },
                  { id: 'u_ops', label: '区域安全负责人 · 罗立成' },
                ].map((item) => (
                  <DropdownMenuItem
                    key={item.id}
                    onSelect={() => {
                      switchUser(item.id);
                      const role = users.find((user) => user.id === item.id)?.role;
                      if (role) navigate(ROLE_HOME_PATH[role]);
                    }}
                    className="gap-2 text-xs"
                  >
                    <UserRound className="size-3.5 text-muted-foreground" />
                    <span className="flex-1">{item.label}</span>
                    {currentUser.id === item.id ? (
                      <span className="text-[10px] text-primary">当前</span>
                    ) : null}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setMode('mobile');
                    navigate('/agent');
                  }}
                  className="gap-2 text-xs"
                >
                  <Smartphone className="size-3.5 text-muted-foreground" />
                  切换到移动端演示
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => logout()}
                  className="gap-2 text-xs text-destructive"
                >
                  <LogOut className="size-3.5" />
                  退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1560px] flex-1 px-3 py-4 sm:px-4 lg:px-6 lg:py-5">
          {location.pathname === '/agent' ? (
            // PC 下个人助手作为普通页面运行在侧栏布局内，限宽居中，保留助手自带的页签栏
            <div className="mx-auto h-[calc(100svh-8.5rem)] min-h-[560px] w-full max-w-[520px] overflow-hidden rounded-lg border border-border bg-background">
              <Outlet />
            </div>
          ) : (
            <Outlet />
          )}
        </main>

        <footer className="border-t border-border/70 bg-card/50 px-4 py-3 text-[10px] text-muted-foreground lg:px-6">
          <div className="mx-auto flex max-w-[1560px] flex-wrap items-center gap-x-4 gap-y-1">
            <span className="flex items-center gap-1.5">
              <Radio className="size-3" />
              演示数据 · {COMPANY_NAME}
            </span>
            <span className="flex items-center gap-1.5">
              <ClipboardList className="size-3" />
              东校区 / 西校区统一值守
            </span>
            <span className="ml-auto tnum">
              {metrics.onlineDeviceCount}/{metrics.totalDeviceCount} 台设备在线
            </span>
          </div>
        </footer>
      </div>

      <SimulationDialog open={simOpen} onOpenChange={setSimOpen} />
    </div>
  );
};
