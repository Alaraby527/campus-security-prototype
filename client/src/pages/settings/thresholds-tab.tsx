import React from 'react';

import { LevelBadge } from '@/components/security/badges';
import { Panel } from '@/components/security/page-header';
import { LEVEL_LABELS, LEVEL_RULES } from '@/store/labels';
import type { AlarmLevel } from '@/store/types';

import { SaveBar } from './save-bar';
import { ThresholdField } from './threshold-field';
import {
  toPercent,
  type ThresholdDraft,
  type ThresholdErrors,
} from './use-threshold-draft';

interface ThresholdsTabProps {
  draft: ThresholdDraft;
  errors: ThresholdErrors;
  dirty: boolean;
  setField: (key: keyof ThresholdDraft, value: string) => void;
  save: () => boolean;
  reset: () => void;
}

const LEVELS: AlarmLevel[] = ['L1', 'L2', 'L3'];

export const ThresholdsTab: React.FC<ThresholdsTabProps> = ({
  draft,
  errors,
  dirty,
  setField,
  save,
  reset,
}) => {
  const l1: number = toPercent(draft.l1Max, 55);
  const l2: number = toPercent(draft.l2Max, 80);

  return (
    <div className="space-y-4">
      <Panel
        title="置信度分级阈值"
        subtitle="决定识别结果进入 L1 记录、L2 待确认还是 L3 自动处置"
      >
        <div className="space-y-5 p-4">
          <ThresholdField
            id="threshold-l1"
            label="L1 置信度上限"
            hint="低于该置信度仅记录为 L1，不打扰值班员。"
            unit="%"
            value={draft.l1Max}
            min={0}
            max={100}
            step={1}
            error={errors.l1Max}
            onChange={(value: string) => setField('l1Max', value)}
          />
          <ThresholdField
            id="threshold-l2"
            label="L2 置信度上限"
            hint="超过该置信度直接进入 L3 自动处置，两者之间为 L2 人工确认。"
            unit="%"
            value={draft.l2Max}
            min={0}
            max={100}
            step={1}
            error={errors.l2Max}
            onChange={(value: string) => setField('l2Max', value)}
          />

          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/20 px-3 py-2.5">
            <LevelBadge level="L1" />
            <span className="text-[11px] text-muted-foreground tnum">
              ≤ {l1}%
            </span>
            <span className="h-3 w-px bg-border" />
            <LevelBadge level="L2" />
            <span className="text-[11px] text-muted-foreground tnum">
              {l1}% – {l2}%
            </span>
            <span className="h-3 w-px bg-border" />
            <LevelBadge level="L3" />
            <span className="text-[11px] text-muted-foreground tnum">
              &gt; {l2}%
            </span>
          </div>
        </div>
      </Panel>

      <Panel
        title="人群密度与升级时限"
        subtitle="踩踏风险判定阈值与超时升级的计时基准"
      >
        <div className="space-y-5 p-4">
          <ThresholdField
            id="threshold-density-warn"
            label="密度预警阈值"
            hint="超过该密度进入 L2 观察，并推送至值班席。"
            unit="人/㎡"
            value={draft.densityWarn}
            min={0}
            max={20}
            step={0.5}
            error={errors.densityWarn}
            onChange={(value: string) => setField('densityWarn', value)}
          />
          <ThresholdField
            id="threshold-density-critical"
            label="密度严重阈值"
            hint="超过该密度直接判定为 L3，联动声光与疏散广播。"
            unit="人/㎡"
            value={draft.densityCritical}
            min={0}
            max={20}
            step={0.5}
            error={errors.densityCritical}
            onChange={(value: string) => setField('densityCritical', value)}
          />
          <ThresholdField
            id="threshold-escalate-seconds"
            label="签收升级时限"
            hint="告警推送后超过该时长未签收，将按升级规则通知上一级。"
            unit="秒"
            value={draft.escalateSeconds}
            min={10}
            max={600}
            step={5}
            error={errors.escalateSeconds}
            onChange={(value: string) => setField('escalateSeconds', value)}
          />
        </div>
      </Panel>

      <Panel title="分级规则说明" subtitle="系统内置的三级分流逻辑">
        <ul className="divide-y divide-border">
          {LEVELS.map((level) => (
            <li key={level} className="flex items-start gap-3 px-4 py-3">
              <LevelBadge level={level} className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[12px] text-foreground">
                  {LEVEL_LABELS[level]}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {LEVEL_RULES[level]}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Panel>

      <SaveBar
        label="保存阈值"
        hint="保存后立即生效，并写入当前浏览器的本地存储；未保存的修改不会影响演示数据。"
        dirty={dirty}
        onReset={reset}
        onSave={() => {
          save();
        }}
      />
    </div>
  );
};
