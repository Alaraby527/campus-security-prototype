import React from 'react';
import { Building2, MapPin } from 'lucide-react';

import { useAppStore } from '@/store/app-store';
import type { Campus } from '@/store/types';

export const CampusesTab: React.FC = () => {
  const { campuses } = useAppStore();

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {campuses.map((campus: Campus) => {
        const totalFloors: number = campus.buildings.reduce(
          (sum, building) => sum + building.floors,
          0,
        );
        return (
          <section
            key={campus.id}
            className="flex flex-col rounded-lg border border-border bg-card p-4 transition-colors hover:border-border/80"
          >
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-sm border border-border bg-muted/60 text-muted-foreground">
                  <Building2 className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-medium">
                    {campus.name}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    校区编号 <span className="tnum">{campus.id}</span>
                  </p>
                </div>
              </div>
              <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                {campus.shortName}
              </span>
            </header>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" />
              <span className="truncate">{campus.address}</span>
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
              <span>
                楼栋 <span className="tnum">{campus.buildings.length}</span> 座
              </span>
              <span>
                合计 <span className="tnum">{totalFloors}</span> 个楼层
              </span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {campus.buildings.map((building) => (
                <span
                  key={building.id}
                  className="inline-flex items-center gap-1 rounded-sm border border-border bg-muted/40 px-2 py-1 text-[11px] text-foreground"
                >
                  {building.name}
                  <span className="text-[10px] text-muted-foreground tnum">
                    {building.floors}F
                  </span>
                </span>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
};
