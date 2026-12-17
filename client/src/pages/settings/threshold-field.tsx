import React from 'react';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';

interface ThresholdFieldProps {
  id: string;
  label: string;
  hint: string;
  unit: string;
  value: string;
  min: number;
  max: number;
  step: number;
  error?: string;
  onChange: (value: string) => void;
}

const clampValue = (value: string, min: number, max: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.min(max, Math.max(min, parsed));
};

export const ThresholdField: React.FC<ThresholdFieldProps> = ({
  id,
  label,
  hint,
  unit,
  value,
  min,
  max,
  step,
  error,
  onChange,
}) => (
  <div>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-[12px] text-foreground">
          {label}
        </Label>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {hint}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-invalid={error ? true : undefined}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            onChange(event.target.value)
          }
          className="h-8 w-[90px] text-right text-xs tnum"
        />
        <span className="w-10 shrink-0 text-[11px] text-muted-foreground">
          {unit}
        </span>
      </div>
    </div>
    <Slider
      className="mt-3"
      min={min}
      max={max}
      step={step}
      value={[clampValue(value, min, max)]}
      onValueChange={(values: number[]) => onChange(String(values[0]))}
      aria-label={`${label}滑杆`}
    />
    <p
      className={cn(
        'mt-1.5 min-h-[14px] text-[11px] text-destructive',
        error ? 'block' : 'hidden',
      )}
    >
      {error}
    </p>
  </div>
);
