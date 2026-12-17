import type { AlertSilence, EventType, SecurityEvent } from './types';

type SilenceTarget = {
  campusId: string;
  buildingId?: string;
  areaName?: string;
  type?: EventType;
};

export const isSilenceActive = (
  silence: AlertSilence,
  nowMs: number = Date.now(),
): boolean => new Date(silence.expiresAt).getTime() > nowMs;

export const silenceMatchesTarget = (
  silence: AlertSilence,
  target: SilenceTarget,
): boolean => {
  if (silence.campusId !== target.campusId) return false;
  if (silence.buildingId && silence.buildingId !== target.buildingId) return false;
  if (silence.areaName && silence.areaName !== target.areaName) return false;
  if (silence.type && silence.type !== target.type) return false;
  return true;
};

export const activeSilences = (
  silences: AlertSilence[],
  nowMs: number = Date.now(),
): AlertSilence[] => silences.filter((silence) => isSilenceActive(silence, nowMs));

/** 找出覆盖某条事件（校区 / 楼栋 / 区域 / 类型）且尚未到期的静音规则 */
export const matchingSilence = (
  silences: AlertSilence[],
  event: Pick<SecurityEvent, 'campusId' | 'buildingId' | 'areaName' | 'type'>,
  nowMs: number = Date.now(),
): AlertSilence | undefined =>
  activeSilences(silences, nowMs).find((silence) =>
    silenceMatchesTarget(silence, {
      campusId: event.campusId,
      buildingId: event.buildingId,
      areaName: event.areaName,
      type: event.type,
    }),
  );

/** 静音范围的一句话说明（列表 / 处置卡通用） */
export const describeSilenceScope = (
  silence: AlertSilence,
  typeLabel: (type: EventType) => string,
): string => {
  const parts: string[] = [];
  if (silence.buildingName) parts.push(silence.buildingName);
  else parts.push('全部楼栋');
  if (silence.areaName) parts.push(silence.areaName);
  parts.push(silence.type ? typeLabel(silence.type) : '全部告警类型');
  return parts.join(' · ');
};
