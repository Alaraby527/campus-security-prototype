import { ROLE_HOME_PATH } from '@/store/labels';
import type { Role } from '@/store/types';

export const ROLE_HOME: Record<Role, string> = ROLE_HOME_PATH;

export const ROLE_HOME_LABEL: Record<Role, string> = {
  duty: '安全值守工作台',
  patrol: '我的巡检任务',
  safety: '安全管理总览',
  ops: '多校区运营',
};

export const ROLE_HOME_DESC: Record<Role, string> = {
  duty: '接警、确认、广播、派单、消警',
  patrol: '接单、到场打卡、回传、处置完成',
  safety: '风险、演练、报告、隐患跟进',
  ops: '多校区看板、响应时效、闭环率',
};

/**
 * 各角色可访问的路由前缀。
 * 未列出的路由会被 Layout 重定向到角色首页。
 */
const ROLE_ROUTES: Record<Role, string[]> = {
  duty: ['/', '/monitor', '/alerts', '/prevention', '/attendance', '/assistant'],
  patrol: ['/mobile'],
  safety: ['/', '/alerts', '/prevention', '/attendance', '/mobile', '/assistant', '/settings'],
  ops: ['/operations', '/devices', '/alerts', '/prevention', '/attendance', '/assistant', '/settings'],
};

export const canAccess = (role: Role, pathname: string): boolean => {
  if (role === 'patrol') {
    return pathname === '/mobile' || pathname.startsWith('/alerts/');
  }
  return ROLE_ROUTES[role].some((base) =>
    base === '/' ? pathname === '/' : pathname === base || pathname.startsWith(`${base}/`),
  );
};