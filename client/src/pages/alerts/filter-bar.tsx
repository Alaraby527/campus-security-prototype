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
  const moreActive = filters.level !== 'all' || filters.type !== 'all';

  return (
    <div className="space-y-2 rounded-lg border border-border bg-card p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full min-w-0 sm:min-w-[200px] sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filters.keyword}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              onFiltersChange({ ...filters, keyword: event.target.value })
            }
            placeholder="搜楼栋、区域或告警编号"
            aria-label="搜索告警事件"
            className="h-10 pl-9 text-[15px]"
          />
        </div>

        <Select
          value={filters.status}
          onValueChange={(value: string) =>
            onFiltersChange({
              ...filters,
              todayClosed: false,
              status: value as EventFilters['status'],
            })
          }
        >
          <SelectTrigger className="h-10 w-full text-[15px] sm:w-[140px]" aria-label="按状态筛选">
            <SelectValue placeholder="状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="active">待处置（未完成）</SelectItem>
            {STATUS_ORDER.map((status) => (
              <SelectItem key={status} value={status}>
                {STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {active ? (
          <Button
            variant="ghost"
            size="sm"
            className="h-10 w-full text-[14px] sm:w-auto"
            onClick={() => onFiltersChange(DEFAULT_FILTERS)}
          >
            <RotateCcw />
            清除筛选
          </Button>
        ) : null}
      </div>

      <details className="fold-panel">
        <summary className="inline-flex items-center gap-1 text-[14px] text-muted-foreground transition-colors hover:text-foreground">
          更多筛选：校区、等级、类型
          {moreActive ? <span className="text-primary">（已设置）</span> : null}
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Select value={campusId} onValueChange={onCampusChange}>
            <SelectTrigger className="h-10 w-full text-[15px] sm:w-[132px]" aria-label="按校区筛选">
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
              onFiltersChange({
                ...filters,
                todayClosed: false,
                level: value as EventFilters['level'],
              })
            }
          >
            <SelectTrigger className="h-10 w-full text-[15px] sm:w-[168px]" aria-label="按等级筛选">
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
              onFiltersChange({
                ...filters,
                todayClosed: false,
                type: value as EventFilters['type'],
              })
            }
          >
            <SelectTrigger className="h-10 w-full text-[15px] sm:w-[140px]" aria-label="按类型筛选">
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
        </div>
      </details>

      <p className="text-[13px] text-muted-foreground tnum">
        找到 {resultCount} 条，一共 {totalCount} 条
      </p>
    </div>
  );
};