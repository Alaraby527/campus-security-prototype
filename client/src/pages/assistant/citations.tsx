import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Siren } from 'lucide-react';

import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

import type { Citation } from './assistant-context';

const ICONS: Record<Citation['kind'], React.FC<{ className?: string }>> = {
  event: Siren,
  plan: BookOpen,
};

export const CitationChips: React.FC<{
  citations: Citation[];
  className?: string;
}> = ({ citations, className }) => {
  const { currentUser } = useAppStore();
  if (citations.length === 0) return null;
  const canOpenPlans = currentUser?.role === 'safety';
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      <span className="text-[10px] text-muted-foreground">依据</span>
      {citations.map((citation) => {
        const Icon = ICONS[citation.kind];
        const clickable = citation.kind !== 'plan' || canOpenPlans;
        const className =
          'inline-flex items-center gap-1 rounded-sm border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground tnum';
        if (!clickable) {
          return (
            <span
              key={`${citation.kind}-${citation.id}`}
              className={className}
            >
              <Icon className="size-3" />
              {citation.label}
            </span>
          );
        }
        return (
          <Link
            key={`${citation.kind}-${citation.id}`}
            to={citation.to}
            className={cn(
              className,
              'transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary',
            )}
          >
            <Icon className="size-3" />
            {citation.label}
          </Link>
        );
      })}
    </div>
  );
};
