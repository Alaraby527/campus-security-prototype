import type { SecurityEvent } from './types';

export interface DisposalActions {
  confirm: boolean;
  falseAlarm: boolean;
  broadcast: boolean;
  dispatch: boolean;
  transfer: boolean;
  clear: boolean;
  report: boolean;
}

/** 处置卡与事件详情共用的唯一动作规则。 */
export const availableActions = (event: SecurityEvent): DisposalActions => {
  const open = event.status === 'pending' || event.status === 'observing';
  const handling = event.status === 'dispatched';
  return {
    confirm: open,
    falseAlarm: open || handling,
    broadcast: handling && !event.broadcastSent,
    dispatch: handling,
    transfer: open || handling,
    clear: handling,
    report: event.status === 'cleared',
  };
};

/** 种子演示事件不参与 30 秒超时计时；学校安全负责人注入的模拟事件正常计时升级。 */
export const isTimedEscalation = (event: SecurityEvent): boolean =>
  !event.isDemo || Boolean(event.simulation);
