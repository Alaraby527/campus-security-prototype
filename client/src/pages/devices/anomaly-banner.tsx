import React from 'react';
import { CircleCheck, TriangleAlert } from 'lucide-react';

import type { SecurityDevice } from '@/store/types';

import { isAbnormal } from './utils';

interface AnomalyBannerProps {
  devices: SecurityDevice[];
}

const VISIBLE_CODES = 10;

export const AnomalyBanner: React.FC<AnomalyBannerProps> = ({ devices }) => {
  const anomalies: SecurityDevice[] = devices.filter((device) =>
    isAbnormal(device.status),
  );
  const offlineCount: number = anomalies.filter(
    (device) => device.status === 'offline',
  ).length;
  const occludedCount: number = anomalies.filter(
    (device) => device.status === 'occluded',
  ).length;
  const noWorkOrderCount: number = anomalies.filter(
    (device) => !device.workOrder,
  ).length;

  if (anomalies.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-[12px] text-muted-foreground">
        <CircleCheck className="size-4 shrink-0 text-status-online" />
        全部设备在线，暂无离线或遮挡异常。
      </div>
    );
  }

  return (
    <div className="rise flex flex-wrap items-start gap-3 rounded-lg border border-status-l2/35 bg-status-l2/[0.07] p-4">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-status-l2/40 bg-status-l2/10 text-status-l2">
        <TriangleAlert className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[13px] font-medium">
            <span className="tnum">{anomalies.length}</span> 台设备异常
          </p>
          <span className="text-[11px] text-muted-foreground">
            <span className="tnum">{offlineCount}</span> 台离线 /{' '}
            <span className="tnum">{occludedCount}</span> 台遮挡
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {anomalies.slice(0, VISIBLE_CODES).map((device) => (
            <span
              key={device.id}
              className="rounded-sm border border-status-l2/30 bg-status-l2/10 px-1.5 py-0.5 text-[10px] text-status-l2 tnum"
            >
              {device.code}
            </span>
          ))}
          {anomalies.length > VISIBLE_CODES ? (
            <span className="px-1.5 py-0.5 text-[10px] text-muted-foreground">
              等 {anomalies.length} 台
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          其中 <span className="tnum">{noWorkOrderCount}</span>{' '}
          台尚未创建运维工单，请在下方「设备清单」对应行点击「创建运维工单」跟进处理。
        </p>
      </div>
      <span className="hidden shrink-0 rounded-sm border border-status-l2/30 bg-status-l2/10 px-2 py-1 text-[10px] text-status-l2 sm:inline-flex">
        异常设备汇总
      </span>
    </div>
  );
};
