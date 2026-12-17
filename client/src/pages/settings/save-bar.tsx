import React from 'react';
import { Save } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface SaveBarProps {
  label: string;
  hint: string;
  onSave: () => void;
  dirty?: boolean;
  onReset?: () => void;
}

export const SaveBar: React.FC<SaveBarProps> = ({
  label,
  hint,
  onSave,
  dirty,
  onReset,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
      {dirty ? (
        <span className="inline-flex shrink-0 items-center rounded-sm border border-status-l2/40 bg-status-l2/10 px-1.5 py-0.5 text-[11px] text-status-l2">
          有未保存的修改
        </span>
      ) : null}
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {dirty && onReset ? (
        <Button variant="outline" size="sm" onClick={onReset}>
          撤销修改
        </Button>
      ) : null}
      <Button size="sm" onClick={onSave}>
        <Save className="size-3.5" />
        {label}
      </Button>
    </div>
  </div>
);
