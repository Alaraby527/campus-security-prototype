import React from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';

import RoutesComponent from './app.tsx';
import './index.css';
import { Toaster } from '@client/src/components/ui/sonner';

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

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
      onClick={resetErrorBoundary}
    >
      重试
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
