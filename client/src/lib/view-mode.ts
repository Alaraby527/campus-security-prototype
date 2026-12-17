import { useSyncExternalStore } from 'react';

export type ViewMode = 'pc' | 'mobile';

export const VIEW_MODE_KEY = 'campus-safety-view-mode-v1';

const listeners = new Set<() => void>();

/** 当前页面是否运行在移动端演示的手机画框 iframe 里 */
export const isEmbeddedFrame = (): boolean =>
  typeof window !== 'undefined' && window.self !== window.top;

/** 真实小屏设备（手机）：直接渲染移动页面，不再套演示画框 */
export const isSmallScreen = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;

const detectDefaultMode = (): ViewMode => (isSmallScreen() ? 'mobile' : 'pc');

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
  // 演示画框 iframe 内切换模式时，外层通过 storage 事件同步
  const onStorage = (event: StorageEvent) => {
    if (event.key === VIEW_MODE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
};

export const useViewMode = () => {
  const mode = useSyncExternalStore(subscribe, getViewMode, () => 'pc' as ViewMode);
  const isMobileMode = mode === 'mobile';
  return {
    mode,
    setMode: setViewMode,
    isMobileMode,
    /** 桌面浏览器上的移动端演示：外层只画手机框，真实页面在 iframe 里 */
    isShellHost: isMobileMode && !isEmbeddedFrame() && !isSmallScreen(),
    /** 按手机布局渲染（iframe 内或真实手机） */
    isMobileNative: isMobileMode && (isEmbeddedFrame() || isSmallScreen()),
  };
};
