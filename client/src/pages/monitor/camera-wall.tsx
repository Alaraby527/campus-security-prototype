import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CameraOff } from 'lucide-react';

import {
  DeviceStatusDot,
  LevelBadge,
  StatusBadge,
} from '@/components/security/badges';
import { CameraScene } from '@/components/security/camera-scene';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { TYPE_LABELS } from '@/store/labels';
import { buildDetection, type CameraTile } from './utils';

interface CameraWallProps {
  tiles: CameraTile[];
  timestamp: string;
  onReset: () => void;
}

export const CameraWall: React.FC<CameraWallProps> = ({
  tiles,
  timestamp,
  onReset,
}) => {
  const onlineCount = tiles.filter(
    (tile: CameraTile) => tile.status === 'online',
  ).length;
  const detectionCount = tiles.filter(
    (tile: CameraTile) => tile.event !== undefined,
  ).length;

  return (
    <Panel
      title="监控墙"
      subtitle={`${onlineCount} / ${tiles.length} 路在线`}
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          AI 识别 {detectionCount} 处
        </span>
      }
      bodyClassName="p-3"
    >
      {tiles.length === 0 ? (
        <EmptyState
          icon={<CameraOff className="size-5" />}
          title="当前筛选下没有摄像头"
          description="切换校区、楼栋或区域查看其它点位，或重置筛选回到全部摄像头。"
          action={
            <Button type="button" size="sm" variant="outline" onClick={onReset}>
              重置筛选
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {tiles.map((tile: CameraTile) => (
            <CameraTileCard key={tile.id} tile={tile} timestamp={timestamp} />
          ))}
        </div>
      )}
    </Panel>
  );
};

const CameraTileCard: React.FC<{ tile: CameraTile; timestamp: string }> = ({
  tile,
  timestamp,
}) => {
  const detection = tile.event ? buildDetection(tile.event) : undefined;
  const online = tile.status === 'online';

  return (
    <article className="rise group overflow-hidden rounded-lg border border-border bg-card transition-colors hover:border-primary/45">
      <div className="relative">
        <CameraScene
          scene={tile.scene}
          code={tile.code}
          detection={detection}
          live={online}
          offline={!online}
          offlineLabel={tile.status === 'occluded' ? '画面遮挡' : '信号丢失'}
          timestamp={timestamp}
          className="aspect-video w-full"
        />
        {tile.event ? (
          <Link
            to={`/alerts?focus=${tile.event.id}`}
            aria-label={`查看 ${tile.buildingName} ${tile.areaName} 告警详情`}
            className="absolute inset-0 z-10 rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        ) : null}
      </div>

      <div className="space-y-2 border-t border-border px-3 py-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-medium">{tile.name}</p>
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {tile.buildingName} · {tile.areaName}
            </p>
          </div>
          <DeviceStatusDot status={tile.status} withLabel />
        </div>

        {tile.event ? (
          <div className="flex items-end justify-between gap-2 border-t border-border/70 pt-2">
            <div className="min-w-0">
              <p className="truncate text-[12px]">
                {TYPE_LABELS[tile.event.type]} · {tile.event.triggerReason}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <LevelBadge level={tile.event.level} compact />
                <StatusBadge status={tile.event.status} />
                <span className="text-[10px] text-muted-foreground tnum">
                  置信度 {tile.event.confidence.toFixed(2)}
                </span>
              </div>
            </div>
            <Link
              to={`/alerts?focus=${tile.event.id}`}
              className="inline-flex shrink-0 items-center gap-1 text-[11px] text-primary transition-colors hover:text-primary/80"
            >
              进入详情
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        ) : (
          <p className="border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
            {tile.status === 'offline'
              ? '信号丢失 · 设备离线，已通知运维'
              : tile.status === 'occluded'
                ? '画面遮挡 · 已推送运维核查'
                : '画面正常 · 暂无 AI 识别目标'}
          </p>
        )}
      </div>
    </article>
  );
};
