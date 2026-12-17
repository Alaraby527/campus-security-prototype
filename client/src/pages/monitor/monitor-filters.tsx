import React from 'react';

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
  <Panel bodyClassName="grid grid-cols-2 gap-2 px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
    <div className="col-span-2 flex max-w-full items-center gap-1 overflow-x-auto rounded-md border border-border bg-muted/40 p-1 sm:col-span-1">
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
              'text-[13px]',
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
      <SelectTrigger size="sm" className="w-full text-[13px] sm:w-[190px]" aria-label="选择楼栋">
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

    <Select value={areaName} onValueChange={onAreaChange}>
      <SelectTrigger size="sm" className="w-full text-[13px] sm:w-[190px]" aria-label="选择区域">
        <SelectValue placeholder="全部区域" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">全部区域</SelectItem>
        {areaOptions.map((name: string) => (
          <SelectItem key={name} value={name}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>

    <div className="col-span-2 ml-auto flex items-center gap-3 text-[12px] text-muted-foreground sm:col-span-1">
      <span className="tnum">摄像头 {visibleCameras}</span>
      <span className="h-3 w-px bg-border" aria-hidden />
      <span className="tnum">设备 {visibleDevices}</span>
    </div>
  </Panel>
);
