import React from 'react';
import { Save } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface SaveBarProps {
  label: string;
  hint: string;
  onSave: () => void;
}

export const SaveBar: React.FC<SaveBarProps> = ({ label, hint, onSave }) => (
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
    <p className="text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
    <Button size="sm" onClick={onSave}>
      <Save className="size-3.5" />
      {label}
    </Button>
  </div>
);
