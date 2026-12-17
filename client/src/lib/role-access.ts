import { ROLE_HOME_PATH } from '@/store/labels';
import type { Role } from '@/store/types';

export const ROLE_HOME: Record<Role, string> = ROLE_HOME_PATH;

export const ROLE_HOME_LABEL: Record<Role, string> = {
  patrol: '我的任务',
  safety: '校园安全工作台',
  ops: '多校区运营',
};

export const ROLE_HOME_DESC: Record<Role, string> = {
  patrol: '接单、到场打卡、回传、处置完成',
  safety: '本校告警处置、派单调度、在岗复核',
  ops: '多校区统筹、响应时效、阈值与权限',
};

/**
 * 各角色可访问的路由前缀。
 * 未列出的路由会被 Layout 重定向到角色首页。
 */
const ROLE_ROUTES: Record<Role, string[]> = {
  patrol: ['/agent', '/mobile', '/map'],
  safety: ['/agent', '/', '/map', '/monitor', '/alerts', '/prevention', '/attendance', '/mobile', '/assistant', '/settings'],
  ops: ['/agent', '/operations', '/devices', '/map', '/alerts', '/prevention', '/attendance', '/assistant', '/settings'],
};

export const canAccess = (role: Role, pathname: string): boolean => {
  if (role === 'patrol') {
    return (
      pathname === '/agent' ||
      pathname === '/mobile' ||
      pathname === '/map' ||
      pathname.startsWith('/alerts/')
    );
  }
  return ROLE_ROUTES[role].some((base) =>
    base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`),
  );
};