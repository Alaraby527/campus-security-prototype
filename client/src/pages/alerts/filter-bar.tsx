import React from 'react';
import { RotateCcw, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { LEVEL_LABELS, STATUS_LABELS, TYPE_LABELS } from '@/store/labels';
import type { Campus } from '@/store/types';
import { LEVEL_ORDER, STATUS_ORDER, TYPE_ORDER } from './options';
import type { EventFilters } from './utils';
import { DEFAULT_FILTERS, hasActiveFilters } from './utils';

interface FilterBarProps {
  filters: EventFilters;
  onFiltersChange: (filters: EventFilters) => void;
  campusId: string;
  campuses: Campus[];
  onCampusChange: (campusId: string) => void;
  resultCount: number;
  totalCount: number;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  onFiltersChange,
  campusId,
  campuses,
  onCampusChange,
  resultCount,
  totalCount,
}) => {
  const active = hasActiveFilters(filters);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
      <div className="relative min-w-[220px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={filters.keyword}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            onFiltersChange({ ...filters, keyword: event.target.value })
          }
          placeholder="搜索事件编号 / 楼栋 / 区域 / 触发原因"
          aria-label="搜索告警事件"
          className="h-8 pl-8 text-xs"
        />
      </div>

      <Select value={campusId} onValueChange={onCampusChange}>
        <SelectTrigger className="h-8 w-[128px] text-xs" aria-label="按校区筛选">
          <SelectValue placeholder="校区" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部校区</SelectItem>
          {campuses.map((campus) => (
            <SelectItem key={campus.id} value={campus.id}>
              {campus.shortName}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.level}
        onValueChange={(value: string) =>
          onFiltersChange({ ...filters, todayClosed: false, level: value as EventFilters['level'] })
        }
      >
        <SelectTrigger className="h-8 w-[112px] text-xs" aria-label="按等级筛选">
          <SelectValue placeholder="等级" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部等级</SelectItem>
          {LEVEL_ORDER.map((level) => (
            <SelectItem key={level} value={level}>
              {LEVEL_LABELS[level]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.type}
        onValueChange={(value: string) =>
          onFiltersChange({ ...filters, todayClosed: false, type: value as EventFilters['type'] })
        }
      >
        <SelectTrigger className="h-8 w-[118px] text-xs" aria-label="按类型筛选">
          <SelectValue placeholder="类型" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部类型</SelectItem>
          {TYPE_ORDER.map((type) => (
            <SelectItem key={type} value={type}>
              {TYPE_LABELS[type]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={filters.status}
        onValueChange={(value: string) =>
          onFiltersChange({ ...filters, todayClosed: false, status: value as EventFilters['status'] })
        }
      >
        <SelectTrigger className="h-8 w-[118px] text-xs" aria-label="按状态筛选">
          <SelectValue placeholder="状态" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">全部状态</SelectItem>
          {STATUS_ORDER.map((status) => (
            <SelectItem key={status} value={status}>
              {STATUS_LABELS[status]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <span className="ml-auto text-[11px] text-muted-foreground tnum">
        命中 {resultCount} / {totalCount} 条
      </span>

      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onFiltersChange(DEFAULT_FILTERS)}
        >
          <RotateCcw />
          重置筛选
        </Button>
      ) : null}
    </div>
  );
};
