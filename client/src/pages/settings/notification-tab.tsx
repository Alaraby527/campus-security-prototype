import React from 'react';
import { ArrowRight, BellRing } from 'lucide-react';

import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';
import { ROLE_HOME_HINT, ROLE_LABELS } from '@/store/labels';
import type { Role } from '@/store/types';

import { SaveBar } from './save-bar';
import { ThresholdField } from './threshold-field';
import {
  ROLE_OPTIONS,
  toDecimal,
  type ThresholdDraft,
  type ThresholdErrors,
} from './use-threshold-draft';

interface NotificationTabProps {
  draft: ThresholdDraft;
  errors: ThresholdErrors;
  dirty: boolean;
  setField: (key: keyof ThresholdDraft, value: string) => void;
  toggleNotifyRole: (role: Role) => void;
  setEscalateTo: (role: Role) => void;
  save: () => boolean;
  reset: () => void;
}

const isRole = (value: string): value is Role =>
  ROLE_OPTIONS.some((role) => role === value);

export const NotificationTab: React.FC<NotificationTabProps> = ({
  draft,
  errors,
  dirty,
  setField,
  toggleNotifyRole,
  setEscalateTo,
  save,
  reset,
}) => {
  const seconds: number = Math.round(toDecimal(draft.escalateSeconds, 30, 600));
  const escalateLabel: string = ROLE_LABELS[draft.escalateTo];

  return (
    <div className="space-y-4">
      <Panel
        title="通知对象"
        subtitle="告警推送时同时通知的角色，可多选"
        extra={
          <span className="text-[11px] text-muted-foreground tnum">
            已选 {draft.notifyRoles.length} 个
          </span>
        }
      >
        <div className="p-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {ROLE_OPTIONS.map((role) => {
              const checked: boolean = draft.notifyRoles.includes(role);
              return (
                <label
                  key={role}
                  className={cn(
                    'flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2.5 transition-colors',
                    checked
                      ? 'border-primary/40 bg-primary/[0.06]'
                      : 'border-border bg-muted/20 hover:border-border/80 hover:bg-accent/40',
                  )}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleNotifyRole(role)}
                    aria-label={`通知 ${ROLE_LABELS[role]}`}
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium">
                      {ROLE_LABELS[role]}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
                      {ROLE_HOME_HINT[role]}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {errors.notifyRoles ? (
            <p className="mt-2 text-[11px] text-destructive">
              {errors.notifyRoles}
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel title="升级规则" subtitle="超时未签收时的兜底通知链路">
        <div className="space-y-5 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] text-foreground">升级通知对象</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                超过签收时限后，告警将升级推送至该角色。
              </p>
            </div>
            <Select
              value={draft.escalateTo}
              onValueChange={(value: string) => {
                if (isRole(value)) setEscalateTo(value);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-[190px]"
                aria-label="升级通知对象"
              >
                <SelectValue placeholder="选择角色" />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((role) => (
                  <SelectItem key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ThresholdField
            id="notify-escalate-seconds"
            label="签收升级时限"
            hint="与阈值共用同一配置，修改后一并保存。"
            unit="秒"
            value={draft.escalateSeconds}
            min={10}
            max={600}
            step={5}
            error={errors.escalateSeconds}
            onChange={(value: string) => setField('escalateSeconds', value)}
          />

          <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/20 px-3 py-3 sm:flex-row sm:items-center">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-foreground">
              <BellRing className="size-3.5 text-status-l2" />
              待确认告警
            </span>
            <ArrowRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
            <span className="text-[11px] text-muted-foreground">
              <span className="tnum">{seconds}</span> 秒未签收
            </span>
            <ArrowRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:block" />
            <span className="text-[11px] text-status-l2">
              升级至{escalateLabel}
            </span>
          </div>
        </div>
      </Panel>

      <SaveBar
        label="保存通知与升级设置"
        hint="通知对象、升级对象与签收时限与告警阈值共用同一份配置，保存后立即生效。"
        dirty={dirty}
        onReset={reset}
        onSave={() => {
          save();
        }}
      />
    </div>
  );
};
