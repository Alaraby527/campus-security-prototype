import React from 'react';

import { CameraScene } from '@/components/security/camera-scene';
import { Panel } from '@/components/security/page-header';
import { TYPE_LABELS } from '@/store/labels';
import type { SecurityEvent } from '@/store/types';

import { clockOf, dateOf, detectionToneOf } from './helpers';

const FRAME_LABELS: string[] = ['触发瞬间', '识别框锁定', '复核取样'];
const FRAME_OFFSETS: number[] = [0, 4000, 12000];

interface EvidencePanelProps {
  event: SecurityEvent;
  privacyMask?: boolean;
}

export const EvidencePanel: React.FC<EvidencePanelProps> = ({
  event,
  privacyMask = false,
}) => {
  const base = new Date(event.createdAt).getTime();
  const frames = FRAME_OFFSETS.map((offset, index) => ({
    label: FRAME_LABELS[index],
    time: clockOf(new Date(base + offset).toISOString()),
  }));

  return (
    <Panel
      title="证据片段"
      subtitle={`${event.cameraId ?? event.source} · 连续帧采样（示意帧）`}
      extra={
        <span className="text-[11px] text-muted-foreground tnum">
          {dateOf(event.createdAt)}
        </span>
      }
    >
      <div className="grid grid-cols-3 gap-2 p-4">
        {frames.map((frame, index) => (
          <figure key={`${frame.time}-${index}`} className="space-y-1.5">
            <CameraScene
              scene={event.scene}
              code={`${event.cameraId ?? 'CAM'}-0${index + 1}`}
              compact
              privacyMask={privacyMask}
              timestamp={frame.time}
              detection={
                index === 1
                  ? {
                      label: TYPE_LABELS[event.type],
                      tone: detectionToneOf(event.type),
                      confidence: event.confidence,
                    }
                  : undefined
              }
              className="h-[92px] w-full"
            />
            <figcaption className="flex items-center justify-between gap-1 text-[10px] text-muted-foreground">
              <span className="truncate">{frame.label}</span>
              <span className="shrink-0 tnum">{frame.time}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Panel>
  );
};
