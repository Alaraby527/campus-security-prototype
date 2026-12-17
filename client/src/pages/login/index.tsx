import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CircleAlert,
  LockKeyhole,
  Monitor,
  ShieldCheck,
  Smartphone,
  UserRound,
  Waves,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CameraScene } from '@/components/security/camera-scene';
import { useAppStore } from '@/store/app-store';
import { canAccess, ROLE_HOME } from '@/lib/role-access';
import { useViewMode, type ViewMode } from '@/lib/view-mode';
import { cn } from '@/lib/utils';
import { users } from '@/store/demo-data';
import { COMPANY_NAME } from '@/store/demo-data';

const DEMO_ACCOUNTS = [
  {
    username: 'patrol',
    role: '保安',
    name: '李卫东',
    note: '一线执勤：接单处置、在岗应答与异议',
  },
  {
    username: 'manager',
    role: '学校安全负责人',
    name: '周敏',
    note: '本校告警处置、派单调度、在岗复核',
  },
  {
    username: 'ops',
    role: '区域安全负责人',
    name: '罗立成',
    note: '多校区统筹、区域考核、阈值与权限',
  },
];

const LoginPage: React.FC = () => {
  const { login, currentUser, metrics, users } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('patrol');
  const [password, setPassword] = useState('123456');
  const [error, setError] = useState<string | null>(null);

  const { mode, setMode } = useViewMode();
  const homeFor = (role: (typeof users)[number]['role']): string =>
    mode === 'mobile' ? '/agent' : ROLE_HOME[role];

  const VIEW_OPTIONS: Array<{
    id: ViewMode;
    label: string;
    desc: string;
    icon: typeof Monitor;
  }> = [
    { id: 'pc', label: 'PC 端', desc: '全局看板 · 派单处置', icon: Monitor },
    { id: 'mobile', label: '移动端', desc: 'Personal Agent · 主动提醒', icon: Smartphone },
  ];

  if (currentUser) {
    return <Navigate to={homeFor(currentUser.role)} replace />;
  }

  const requestedFrom = (location.state as { from?: string } | null)?.from;
  const targetFor = (username: string): string => {
    const role = users.find((user) => user.username === username)?.role ?? 'safety';
    const fromPath = requestedFrom?.split('?')[0];
    return requestedFrom && fromPath && canAccess(role, fromPath)
      ? requestedFrom
      : homeFor(role);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const ok = login(username, password);
    if (!ok) {
      setError('账号或密码不正确，请使用下方演示账号');
      return;
    }
    setError(null);
    navigate(targetFor(username), { replace: true });
  };

  const handleQuickLogin = (account: string) => {
    const ok = login(account, '123456');
    if (!ok) {
      setError('演示账号登录失败');
      return;
    }
    navigate(targetFor(account), { replace: true });
  };

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_0.9fr]">
      <section className="relative hidden overflow-hidden border-r border-border lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="tech-grid pointer-events-none absolute inset-0 opacity-80" />
        <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-primary/[0.12] blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-[360px] w-[360px] rounded-full bg-info/[0.12] blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-info text-white shadow-sm">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <p className="text-[13px] font-semibold leading-tight">
                校园安防智能预警平台
              </p>
              <p className="text-[10px] text-muted-foreground">
                {COMPANY_NAME} · 明德实验学校
              </p>
            </div>
          </div>

          <h1 className="font-display mt-14 max-w-[440px] text-[38px] font-semibold leading-[1.15] tracking-tight">
            让每一次异常
            <br />
            在 30 秒内被看见
          </h1>
          <p className="mt-4 max-w-[400px] text-[13px] leading-relaxed text-muted-foreground">
            在岗状态、火灾、人群聚集与冲突、异常车辆四类场景持续识别，L2 事件自动复核，L3 事件直接触发本地声光与预置广播。保安、学校安全负责人、区域安全负责人层层递进，共用一条处置链路。
          </p>
        </div>

        <div className="relative mt-10 grid grid-cols-2 gap-2.5">
          <CameraScene
            scene="corridor"
            code="DORM-A-3F-02"
            detection={{ label: '烟雾', tone: 'smoke', confidence: 0.86 }}
            live
            timestamp="23:41:07"
          />
          <CameraScene
            scene="stairs"
            code="TEACH-B-2F-ST"
            detection={{ label: '人群 6.8 人/㎡', tone: 'crowd' }}
            live
            timestamp="23:41:07"
          />
          <CameraScene
            scene="guard"
            code="GATE-E-02"
            detection={{ label: '疑似睡岗', tone: 'guard', confidence: 0.82 }}
            live
            timestamp="23:41:06"
          />
          <CameraScene
            scene="gate"
            code="GATE-E-01"
            detection={{ label: '未授权车辆闯入', tone: 'vehicle', confidence: 0.93 }}
            live
            timestamp="23:41:05"
          />
        </div>

        <div className="relative mt-8 grid grid-cols-3 gap-4 border-t border-border pt-5">
          <div>
            <p className="font-display text-2xl font-semibold tnum">
              {metrics.totalDeviceCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">接入设备</p>
          </div>
          <div>
            <p className="font-display text-2xl font-semibold tnum">
              {metrics.avgFirstActionMinutes ?? '—'}
              {metrics.avgFirstActionMinutes !== null ? (
                <span className="ml-1 text-xs text-muted-foreground">min</span>
              ) : null}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">平均首次干预</p>
          </div>
          <div>
            <p className="font-display text-2xl font-semibold tnum">
              {metrics.pendingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">待处置事件</p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[380px]">
          <div className="lg:hidden">
            <div className="mb-8 flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-info text-white shadow-sm">
                <ShieldCheck className="size-5" />
              </span>
              <p className="text-sm font-semibold">校园安防智能预警平台</p>
            </div>
          </div>

          <div className="mb-6">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium">先选择演示端</p>
              <span className="text-[10px] text-muted-foreground">
                一个屏幕即可切换演示
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="选择演示端">
              {VIEW_OPTIONS.map((option) => {
                const Icon = option.icon;
                const selected = mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setMode(option.id)}
                    className={cn(
                      'relative rounded-lg border p-3 text-left transition-colors',
                      selected
                        ? 'border-primary bg-primary/[0.06] shadow-sm'
                        : 'border-border bg-card hover:border-primary/40 hover:bg-primary/[0.03]',
                    )}
                  >
                    {selected ? (
                      <span className="absolute right-2 top-2 flex size-4 items-center justify-center rounded-full bg-primary text-white">
                        <Check className="size-3" />
                      </span>
                    ) : null}
                    <Icon
                      className={cn(
                        'size-4',
                        selected ? 'text-primary' : 'text-muted-foreground',
                      )}
                    />
                    <span className="mt-1.5 block text-xs font-medium">
                      {option.label}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                      {option.desc}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
              {mode === 'mobile'
                ? '登录后直接进入手机 Personal Agent；电脑上会以手机画框展示。'
                : '登录后进入该角色的 PC 看板；演示中可随时切到移动端。'}
            </p>
          </div>

          <h2 className="font-display text-[26px] font-semibold tracking-tight">
            登入安防平台
          </h2>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            使用演示账号进入（已预填演示默认），可在系统内随时切换角色。
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs">
                账号
              </Label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="username"
                  value={username}
                  autoComplete="username"
                  onChange={(event) => {
                    setUsername(event.target.value);
                    setError(null);
                  }}
                  className="pl-9"
                  placeholder="patrol"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs">
                密码
              </Label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  autoComplete="current-password"
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError(null);
                  }}
                  className="pl-9"
                  placeholder="••••••"
                />
              </div>
            </div>

            {error ? (
              <p
                role="alert"
                className="flex items-center gap-1.5 rounded-sm border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive"
              >
                <CircleAlert className="size-3.5" />
                {error}
              </p>
            ) : null}

            <Button type="submit" className="w-full gap-1.5">
              登入
              <ArrowRight className="size-4" />
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-[10px] tracking-widest text-muted-foreground">
              演示账号一键登录
            </span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="grid gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.username}
                type="button"
                onClick={() => handleQuickLogin(account.username)}
                className="group flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-primary/[0.05]"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] text-muted-foreground transition-colors group-hover:bg-primary/15 group-hover:text-primary">
                  {account.name.slice(0, 1)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-1.5">
                    <span className="text-xs font-medium">{account.role}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {account.name}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                    {account.note}
                  </span>
                </span>
                <ArrowRight className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </button>
            ))}
          </div>

          <p className="mt-6 flex items-start gap-1.5 text-[10px] leading-relaxed text-muted-foreground/70">
            <Waves className="mt-0.5 size-3 shrink-0" />
            账号密码统一为 123456。演示数据保存在当前浏览器，仅用于产品原型预览。
          </p>
        </div>
      </section>
    </div>
  );
};

export default LoginPage;
