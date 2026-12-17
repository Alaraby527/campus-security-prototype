import React, { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';

import { Skeleton } from '@client/src/components/ui/skeleton';
import { useViewMode } from '@/lib/view-mode';
import { Layout } from './components/Layout';
import NotFound from './pages/NotFound/NotFound';
import HomePage from './pages/home';
import LoginPage from './pages/login';
import { AppStoreProvider } from './store/app-store';

const MonitorPage = lazy(() => import('./pages/monitor'));
const AlertsPage = lazy(() => import('./pages/alerts'));
const EventDetailPage = lazy(() => import('./pages/event-detail'));
const PreventionPage = lazy(() => import('./pages/prevention'));
const DevicesPage = lazy(() => import('./pages/devices'));
const AssistantPage = lazy(() => import('./pages/assistant'));
const OperationsPage = lazy(() => import('./pages/operations'));
const SettingsPage = lazy(() => import('./pages/settings'));
const MobilePage = lazy(() => import('./pages/mobile'));
const MobileTasksPage = lazy(() => import('./pages/mobile/tasks-mobile'));
const MobileAgentPage = lazy(() => import('./pages/mobile-agent'));
const AttendancePage = lazy(() => import('./pages/attendance'));
const MapPage = lazy(() => import('./pages/map'));

const PageFallback: React.FC = () => (
  <div className="space-y-5">
    <div className="space-y-2 border-b border-border pb-4">
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-3.5 w-80" />
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[0, 1, 2, 3].map((index) => (
        <Skeleton key={index} className="h-[116px] w-full rounded-lg" />
      ))}
    </div>
    <Skeleton className="h-[320px] w-full rounded-lg" />
  </div>
);

const page = (node: React.ReactNode) => (
  <Suspense fallback={<PageFallback />}>{node}</Suspense>
);

const MobileRoute: React.FC = () => {
  const { isMobileNative } = useViewMode();
  return page(isMobileNative ? <MobileTasksPage /> : <MobilePage />);
};

const RoutesComponent = () => {
  return (
    <AppStoreProvider>
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="monitor" element={page(<MonitorPage />)} />
          <Route path="alerts" element={page(<AlertsPage />)} />
          <Route path="alerts/:eventId" element={page(<EventDetailPage />)} />
          <Route path="prevention" element={page(<PreventionPage />)} />
          <Route path="devices" element={page(<DevicesPage />)} />
          <Route path="assistant" element={page(<AssistantPage />)} />
          <Route path="operations" element={page(<OperationsPage />)} />
          <Route path="settings" element={page(<SettingsPage />)} />
          <Route path="mobile" element={<MobileRoute />} />
          <Route path="agent" element={page(<MobileAgentPage />)} />
          <Route path="attendance" element={page(<AttendancePage />)} />
          <Route path="map" element={page(<MapPage />)} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AppStoreProvider>
  );
};

export default RoutesComponent;
