import React, { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Monitor, Smartphone } from 'lucide-react';

import { setViewMode } from '@/lib/view-mode';

/**
 * 桌面浏览器上的「移动端演示」外壳。
 *
 * 只画手机画框和一个 iframe，不挂 AppStoreProvider、不跑超时升级与识别服务轮询：
 * 真实应用只在 iframe 里运行一份，避免外层和 iframe 两份状态互相覆盖 localStorage。
 */
export const MobileDemoShell: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
  const initialPath =
    location.pathname === '/' || location.pathname === '/operations'
      ? '/agent'
      : location.pathname + location.search;
  const frameSrcRef = useRef(`${basePath}${initialPath}`);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; path?: string } | null;
      if (data?.type === 'cs-mobile-route' && typeof data.path === 'string') {
        navigate(data.path, { replace: true });
      } else if (data?.type === 'cs-switch-to-pc') {
        const target = typeof data.path === 'string' ? data.path : '/';
        // 画框内退出登录只回登录页，保持移动端演示模式；其余为切到 PC 看板
        if (target !== '/login') setViewMode('pc');
        // 整页进入 PC 看板，从同一份 localStorage 重新初始化
        window.location.assign(`${basePath}${target}`);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [basePath, navigate]);

  return (
    <div className="relative flex min-h-[100svh] items-center justify-center bg-muted p-6">
      <button
        type="button"
        onClick={() =>
          frameRef.current?.contentWindow?.postMessage(
            { type: 'cs-switch-to-pc' },
            window.location.origin,
          )
        }
        className="absolute left-6 top-6 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-[14px] font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent"
      >
        <Monitor className="size-4" /> 切换到 PC 看板
      </button>
      <div className="pointer-events-none absolute right-6 top-6 inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[12px] font-medium text-muted-foreground">
        <Smartphone className="size-3.5" /> 移动端演示
      </div>
      <div className="h-[min(860px,calc(100svh-48px))] w-full max-w-[430px] overflow-hidden rounded-[32px] border border-border bg-background shadow-2xl">
        <iframe
          ref={frameRef}
          title="移动端演示"
          src={frameSrcRef.current}
          className="h-full w-full border-0 bg-background"
        />
      </div>
    </div>
  );
};
