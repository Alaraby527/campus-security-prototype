import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useAppStore } from '@/store/app-store';
import type { Role, ThresholdConfig } from '@/store/types';

export const ROLE_OPTIONS: Role[] = ['duty', 'patrol', 'safety', 'ops'];

export interface ThresholdDraft {
  l1Max: string;
  l2Max: string;
  densityWarn: string;
  densityCritical: string;
  escalateSeconds: string;
  notifyRoles: Role[];
  escalateTo: Role;
}

export type ThresholdField =
  | 'l1Max'
  | 'l2Max'
  | 'densityWarn'
  | 'densityCritical'
  | 'escalateSeconds'
  | 'notifyRoles';

export type ThresholdErrors = Partial<Record<ThresholdField, string>>;

export interface ThresholdDraftResult {
  draft: ThresholdDraft;
  errors: ThresholdErrors;
  isDirty: boolean;
  setField: (key: keyof ThresholdDraft, value: string) => void;
  toggleNotifyRole: (role: Role) => void;
  setEscalateTo: (role: Role) => void;
  save: () => boolean;
  reset: () => void;
}

const toDraft = (thresholds: ThresholdConfig): ThresholdDraft => ({
  l1Max: String(Math.round(thresholds.l1Max * 100)),
  l2Max: String(Math.round(thresholds.l2Max * 100)),
  densityWarn: String(thresholds.densityWarn),
  densityCritical: String(thresholds.densityCritical),
  escalateSeconds: String(thresholds.escalateSeconds),
  notifyRoles: [...thresholds.notifyRoles],
  escalateTo: thresholds.escalateTo,
});

const parseNumber = (value: string): number | null => {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const toPercent = (value: string, fallback: number): number => {
  const parsed = parseNumber(value);
  if (parsed === null) return fallback;
  return Math.min(100, Math.max(0, parsed));
};

export const toDecimal = (
  value: string,
  fallback: number,
  max = 20,
): number => {
  const parsed = parseNumber(value);
  if (parsed === null) return fallback;
  return Math.min(max, Math.max(0, parsed));
};

interface ValidationResult {
  errors: ThresholdErrors;
  patch: Partial<ThresholdConfig> | null;
}

const validateDraft = (draft: ThresholdDraft): ValidationResult => {
  const errors: ThresholdErrors = {};
  const l1 = parseNumber(draft.l1Max);
  const l2 = parseNumber(draft.l2Max);
  const densityWarn = parseNumber(draft.densityWarn);
  const densityCritical = parseNumber(draft.densityCritical);
  const escalateSeconds = parseNumber(draft.escalateSeconds);

  if (l1 === null || l1 < 0 || l1 > 100) {
    errors.l1Max = '请输入 0-100 之间的置信度上限';
  }
  if (l2 === null || l2 < 0 || l2 > 100) {
    errors.l2Max = '请输入 0-100 之间的置信度上限';
  } else if (l1 !== null && l2 <= l1) {
    errors.l2Max = 'L2 上限需大于 L1 上限';
  }

  if (densityWarn === null || densityWarn < 0 || densityWarn > 20) {
    errors.densityWarn = '请输入 0-20 人/㎡ 之间的预警密度';
  }
  if (densityCritical === null || densityCritical < 0 || densityCritical > 20) {
    errors.densityCritical = '请输入 0-20 人/㎡ 之间的严重密度';
  } else if (densityWarn !== null && densityCritical <= densityWarn) {
    errors.densityCritical = '严重阈值需大于预警阈值';
  }

  if (
    escalateSeconds === null ||
    escalateSeconds < 10 ||
    escalateSeconds > 600 ||
    !Number.isInteger(escalateSeconds)
  ) {
    errors.escalateSeconds = '升级时限需为 10-600 之间的整数秒';
  }

  if (draft.notifyRoles.length === 0) {
    errors.notifyRoles = '至少选择一个通知对象';
  }

  if (
    Object.keys(errors).length > 0 ||
    l1 === null ||
    l2 === null ||
    densityWarn === null ||
    densityCritical === null ||
    escalateSeconds === null
  ) {
    return { errors, patch: null };
  }

  return {
    errors,
    patch: {
      l1Max: l1 / 100,
      l2Max: l2 / 100,
      densityWarn,
      densityCritical,
      escalateSeconds,
      notifyRoles: [...draft.notifyRoles],
      escalateTo: draft.escalateTo,
    },
  };
};

export const useThresholdDraft = (): ThresholdDraftResult => {
  const { state, updateThresholds } = useAppStore();
  const thresholds: ThresholdConfig = state.thresholds;
  const [draft, setDraft] = useState<ThresholdDraft>(() => toDraft(thresholds));
  const [errors, setErrors] = useState<ThresholdErrors>({});

  useEffect(() => {
    setDraft(toDraft(thresholds));
    setErrors({});
  }, [thresholds]);

  const setField = useCallback((key: keyof ThresholdDraft, value: string) => {
    setDraft((prev) => {
      if (key === 'notifyRoles' || key === 'escalateTo') return prev;
      return { ...prev, [key]: value };
    });
  }, []);

  const toggleNotifyRole = useCallback((role: Role) => {
    setDraft((prev) => {
      const exists = prev.notifyRoles.includes(role);
      return {
        ...prev,
        notifyRoles: exists
          ? prev.notifyRoles.filter((item) => item !== role)
          : [...prev.notifyRoles, role],
      };
    });
  }, []);

  const setEscalateTo = useCallback((role: Role) => {
    setDraft((prev) => ({ ...prev, escalateTo: role }));
  }, []);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(toDraft(thresholds)),
    [draft, thresholds],
  );

  const reset = useCallback((): void => {
    setDraft(toDraft(thresholds));
    setErrors({});
    toast.success('已撤销未保存的修改');
  }, [thresholds]);

  const save = useCallback((): boolean => {
    const result = validateDraft(draft);
    setErrors(result.errors);
    if (!result.patch) {
      toast.error('设置未保存，请检查标注的输入项');
      return false;
    }
    updateThresholds(result.patch);
    toast.success('告警阈值与升级规则已保存', {
      description: '新规则已生效，并会保留在当前浏览器中。',
    });
    return true;
  }, [draft, updateThresholds]);

  return {
    draft,
    errors,
    isDirty,
    setField,
    toggleNotifyRole,
    setEscalateTo,
    save,
    reset,
  };
};
