import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';

import RoutesComponent from './app.tsx';
import './index.css';
import { Toaster } from '@client/src/components/ui/sonner';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

// 重新部署后旧页面请求旧资源会失败：自动刷新一次拿到新版本，避免停在“页面出错了”
const RELOAD_KEY = 'cs-preload-reload-at';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? '0');
  if (Date.now() - last < 10000) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
});

const ErrorFallback = ({
  error,
  resetErrorBoundary,
}: {
  error: Error;
  resetErrorBoundary: () => void;
}) => (
  <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
    <p className="text-base font-medium">页面出错了</p>
    <p className="max-w-md text-sm text-muted-foreground">{error.message}</p>
    <button
      type="button"
      className="rounded-md border border-border px-3 py-1.5 text-sm"
      onClick={() => {
        sessionStorage.removeItem(RELOAD_KEY);
        window.location.reload();
        resetErrorBoundary();
      }}
    >
      刷新页面
    </button>
  </div>
);

const MainApp = () => (
  <BrowserRouter basename={basename}>
    <ErrorBoundary fallbackRender={ErrorFallback}>
      <RoutesComponent />
      {createPortal(<Toaster />, document.body)}
    </ErrorBoundary>
  </BrowserRouter>
);

createRoot(document.getElementById('root')!).render(<MainApp />);
