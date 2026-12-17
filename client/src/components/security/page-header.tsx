import React from 'react';

import { cn } from '@/lib/utils';

interface PageHeaderProps {
  title: string;
  description?: string;
  children?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  children,
  className,
}) => (
  <div
    className={cn(
      'flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4',
      className,
    )}
  >
    <div className="min-w-0">
      <h1 className="font-display text-[22px] font-semibold leading-tight tracking-tight text-foreground sm:text-[24px]">
        {title}
      </h1>
      {description ? (
        <p className="mt-1 text-[13px] text-muted-foreground">{description}</p>
      ) : null}
    </div>
    {children ? (
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{children}</div>
    ) : null}
  </div>
);

export const Panel: React.FC<{
  title?: React.ReactNode;
  subtitle?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}> = ({ title, subtitle, extra, children, className, bodyClassName }) => (
  <section
    className={cn(
      'flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm',
      className,
    )}
  >
    {title ? (
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-medium tracking-wide sm:text-[13px]">{title}</h2>
          {subtitle ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {extra ? <div className="flex shrink-0 items-center gap-2">{extra}</div> : null}
      </header>
    ) : null}
    <div className={cn('flex-1', bodyClassName)}>{children}</div>
  </section>
);

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, description, icon, action }) => (
  <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
    {icon ? (
      <div className="mb-1 flex size-10 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground">
        {icon}
      </div>
    ) : null}
    <p className="text-sm font-medium">{title}</p>
    <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
      {description}
    </p>
    {action ? <div className="mt-2">{action}</div> : null}
  </div>
);
