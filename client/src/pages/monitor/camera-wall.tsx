import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CameraOff, Eye, ShieldCheck } from 'lucide-react';

import {
  DeviceStatusDot,
  LevelBadge,
  StatusBadge,
} from '@/components/security/badges';
import { CameraScene } from '@/components/security/camera-scene';
import { EmptyState, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { TYPE_PLAIN } from '@/store/labels';
import { buildDetection, type CameraTile } from './utils';

interface CameraWallProps {
  tiles: CameraTile[];
  timestamp: string;
  privacyMask: boolean;
  onTogglePrivacyMask: () => void;
  onReset: () => void;
}

export const CameraWall: React.FC<CameraWallProps> = ({
  tiles,
  timestamp,
  privacyMask,
  onTogglePrivacyMask,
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
      title="监控画面"
      subtitle={`${onlineCount} / ${tiles.length} 路能看到`}
      extra={
        <div className="flex items-center gap-2">
          <span className="hidden text-[13px] text-muted-foreground tnum sm:inline">
            发现异常 {detectionCount} 处
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="gap-1.5 text-[12px]"
            aria-pressed={privacyMask}
            onClick={onTogglePrivacyMask}
          >
            {privacyMask ? <ShieldCheck className="size-3.5" /> : <Eye className="size-3.5" />}
            {privacyMask ? '隐私遮罩已开' : '显示原始画面'}
          </Button>
        </div>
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
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {tiles.map((tile: CameraTile) => (
            <CameraTileCard
              key={tile.id}
              tile={tile}
              timestamp={timestamp}
              privacyMask={privacyMask}
            />
          ))}
        </div>
      )}
    </Panel>
  );
};

const CameraTileCard: React.FC<{
  tile: CameraTile;
  timestamp: string;
  privacyMask: boolean;
}> = ({ tile, timestamp, privacyMask }) => {
  const detection = tile.event ? buildDetection(tile.event) : undefined;
  const online = tile.status === 'online';

  return (
    <article className="rise group overflow-hidden rounded-lg border border-border bg-card">
      <div className="relative">
        <CameraScene
          scene={tile.scene}
          code={tile.code}
          detection={detection}
          live={online}
          offline={!online}
          offlineLabel={tile.status === 'occluded' ? '画面遮挡' : '信号丢失'}
          timestamp={timestamp}
          privacyMask={privacyMask}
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
          <div className="flex flex-wrap items-end justify-between gap-2 border-t border-border/70 pt-2">
            <div className="min-w-0">
              <p className="text-[15px] leading-snug">
                {TYPE_PLAIN[tile.event.type]}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <LevelBadge level={tile.event.level} />
                <StatusBadge status={tile.event.status} />
                <span className="text-[12px] text-muted-foreground tnum">
                  可信度 {Math.round(tile.event.confidence * 100)}%
                </span>
              </div>
            </div>
            <Link
              to={`/alerts?focus=${tile.event.id}`}
              className="inline-flex shrink-0 items-center gap-1 text-[14px] text-primary transition-colors hover:text-primary/80"
            >
              去处理
              <ArrowUpRight className="size-4" />
            </Link>
          </div>
        ) : (
          <p className="border-t border-border/70 pt-2 text-[13px] text-muted-foreground">
            {tile.status === 'offline'
              ? '摄像头连不上了，已经报修'
              : tile.status === 'occluded'
                ? '画面被挡住了，已经报修'
                : '画面正常'}
          </p>
        )}
      </div>
    </article>
  );
};
