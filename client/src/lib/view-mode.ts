import { useSyncExternalStore } from 'react';

export type ViewMode = 'pc' | 'mobile';

export const VIEW_MODE_KEY = 'campus-safety-view-mode-v1';

const listeners = new Set<() => void>();

const detectDefaultMode = (): ViewMode => {
  if (typeof window === 'undefined') return 'pc';
  return window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'pc';
};

export const getViewMode = (): ViewMode => {
  if (typeof window === 'undefined') return 'pc';
  const saved = window.localStorage.getItem(VIEW_MODE_KEY);
  if (saved === 'pc' || saved === 'mobile') return saved;
  return detectDefaultMode();
};

export const setViewMode = (mode: ViewMode) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(VIEW_MODE_KEY, mode);
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useViewMode = () => {
  const mode = useSyncExternalStore(subscribe, getViewMode, () => 'pc' as ViewMode);
  return { mode, setMode: setViewMode, isMobileMode: mode === 'mobile' };
};