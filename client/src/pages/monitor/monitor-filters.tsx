import React from 'react';
import { MapPin } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Panel } from '@/components/security/page-header';
import { cn } from '@/lib/utils';

interface MonitorFiltersProps {
  campusOptions: { id: string; label: string }[];
  activeCampusId: string;
  onCampusChange: (campusId: string) => void;
  buildingOptions: { id: string; label: string }[];
  buildingId: string;
  onBuildingChange: (buildingId: string) => void;
  areaOptions: string[];
  areaName: string;
  onAreaChange: (areaName: string) => void;
  visibleCameras: number;
  visibleDevices: number;
}

export const MonitorFilters: React.FC<MonitorFiltersProps> = ({
  campusOptions,
  activeCampusId,
  onCampusChange,
  buildingOptions,
  buildingId,
  onBuildingChange,
  areaOptions,
  areaName,
  onAreaChange,
  visibleCameras,
  visibleDevices,
}) => (
  <Panel bodyClassName="flex flex-wrap items-center gap-3 px-4 py-3">
    <div className="flex items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
      {campusOptions.map((option: { id: string; label: string }) => {
        const active = option.id === activeCampusId;
        return (
          <Button
            key={option.id}
            type="button"
            size="sm"
            variant={active ? 'default' : 'ghost'}
            aria-pressed={active}
            className={cn(
              'text-[12px]',
              active ? '' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => onCampusChange(option.id)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>

    <Select value={buildingId} onValueChange={onBuildingChange}>
      <SelectTrigger size="sm" className="w-[190px]" aria-label="选择楼栋">
        <SelectValue placeholder="全部楼栋" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">全部楼栋</SelectItem>
        {buildingOptions.map((option: { id: string; label: string }) => (
          <SelectItem key={option.id} value={option.id}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>

    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
        <MapPin className="size-3.5" />
        区域
      </span>
      <AreaChip
        label="全部区域"
        active={areaName === 'all'}
        onClick={() => onAreaChange('all')}
      />
      {areaOptions.map((name: string) => (
        <AreaChip
          key={name}
          label={name}
          active={areaName === name}
          onClick={() => onAreaChange(name)}
        />
      ))}
    </div>

    <div className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground">
      <span className="tnum">摄像头 {visibleCameras}</span>
      <span className="h-3 w-px bg-border" aria-hidden />
      <span className="tnum">设备 {visibleDevices}</span>
    </div>
  </Panel>
);

const AreaChip: React.FC<{
  label: string;
  active: boolean;
  onClick: () => void;
}> = ({ label, active, onClick }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={cn(
      'rounded-full border px-2.5 py-0.5 text-[11px] transition-colors',
      active
        ? 'border-primary/50 bg-primary/12 text-primary'
        : 'border-border bg-card text-muted-foreground hover:border-primary/35 hover:bg-muted/60 hover:text-foreground',
    )}
  >
    {label}
  </button>
);
