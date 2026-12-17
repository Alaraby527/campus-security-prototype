import React from 'react';
import { Film } from 'lucide-react';

import { CameraScene } from '@/components/security/camera-scene';
import { cn } from '@/lib/utils';
import { resolveMediaUrl } from '@/store/api-bridge';
import type { SecurityEvent } from '@/store/types';

type CameraSceneProps = React.ComponentProps<typeof CameraScene>;

interface EventSnapshotProps extends Omit<CameraSceneProps, 'scene' | 'code'> {
  event: SecurityEvent;
}

/**
 * 识别服务上报了截图时显示真实画面与录像链接；否则回落到模拟监控画面。
 */
export const EventSnapshot: React.FC<EventSnapshotProps> = ({
  event,
  className,
  privacyMask = false,
  ...rest
}) => {
  const snapshot = resolveMediaUrl(event.evidence?.snapshotUrl);
  const clip = resolveMediaUrl(event.evidence?.clipUrl);

  if (!snapshot) {
    return (
      <CameraScene
        scene={event.scene}
        code={event.cameraId ?? 'CAM'}
        className={className}
        privacyMask={privacyMask}
        {...rest}
      />
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-md border border-border bg-black ${className ?? ''}`}>
      <img
        src={snapshot}
        alt={`${event.cameraId ?? event.source} 识别截图`}
        className={cn(
          'h-full w-full object-contain',
          privacyMask && 'scale-105 blur-2xl brightness-90 saturate-75',
        )}
      />
      {privacyMask ? (
        <div className="privacy-mask pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-sm border border-primary/35 bg-background/80 px-2 py-1 text-[10px] font-medium text-foreground/85">
            已脱敏
          </span>
        </div>
      ) : null}
      <span className="absolute left-1.5 top-1.5 rounded-sm bg-black/55 px-1 text-[10px] text-white/75 tnum">
        {event.cameraId ?? 'CAM'} · 识别截图
      </span>
      {clip ? (
        <a
          href={clip}
          target="_blank"
          rel="noreferrer"
          className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-sm bg-black/55 px-1.5 py-0.5 text-[10px] text-white/85 hover:bg-black/75"
        >
          <Film className="size-3" />
          查看录像
        </a>
      ) : null}
    </div>
  );
};
