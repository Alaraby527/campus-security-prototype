import React, { useMemo, useState } from 'react';
import { Inbox, MapPin, Navigation, Phone, Search, Volume2 } from 'lucide-react';

import { TypeTag } from '@/components/security/badges';
import { EmptyState, Panel } from '@/components/security/page-header';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { TYPE_LABELS } from '@/store/labels';
import { useAppStore } from '@/store/app-store';
import type { EventType } from '@/store/types';

import { formatDateTime } from './risk';

type TypeFilter = 'all' | EventType;

const PlansTab: React.FC = () => {
  const { state, campuses } = useAppStore();
  const { plans, activeCampusId } = state;

  const scopedCampuses = useMemo(
    () =>
      activeCampusId === 'all'
        ? campuses
        : campuses.filter((campus) => campus.id === activeCampusId),
    [campuses, activeCampusId],
  );

  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [keyword, setKeyword] = useState<string>('');

  const campusPlans = useMemo(
    () =>
      plans.filter(
        (plan) =>
          activeCampusId === 'all' ||
          plan.campusId === activeCampusId,
      ),
    [plans, activeCampusId],
  );

  const buildingOptions = useMemo(() => {
    const scoped =
      campusFilter === 'all'
        ? campusPlans
        : campusPlans.filter((plan) => plan.campusId === campusFilter);
    return Array.from(new Set(scoped.map((plan) => plan.buildingName)));
  }, [campusPlans, campusFilter]);

  const typeOptions = useMemo<EventType[]>(() => {
    const scoped =
      campusFilter === 'all'
        ? campusPlans
        : campusPlans.filter((plan) => plan.campusId === campusFilter);
    return Array.from(new Set(scoped.map((plan) => plan.type)));
  }, [campusPlans, campusFilter]);

  const normalizedKeyword = keyword.trim().toLowerCase();

  const filteredPlans = useMemo(
    () =>
      campusPlans.filter((plan) => {
        if (campusFilter !== 'all' && plan.campusId !== campusFilter) return false;
        if (buildingFilter !== 'all' && plan.buildingName !== buildingFilter) {
          return false;
        }
        if (typeFilter !== 'all' && plan.type !== typeFilter) return false;
        if (!normalizedKeyword) return true;
        const haystack = [
          plan.id,
          plan.title,
          plan.buildingName,
          TYPE_LABELS[plan.type],
          plan.broadcast,
          ...plan.steps,
          ...plan.route,
          ...plan.assemblyPoints,
          ...plan.contacts.map((contact) => `${contact.name} ${contact.role}`),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedKeyword);
      }),
    [campusPlans, campusFilter, buildingFilter, typeFilter, normalizedKeyword],
  );

  const campusName = (id: string): string =>
    campuses.find((campus) => campus.id === id)?.shortName ?? '全部校区';

  const resetFilters = (): void => {
    setCampusFilter('all');
    setBuildingFilter('all');
    setTypeFilter('all');
    setKeyword('');
  };

  return (
    <div className="space-y-4">
      <Panel
        title="预案筛选与检索"
        subtitle="按关键词检索预案原文，或按校区、楼栋与事件类型定位；展开查看路线、集合点、联系人与广播模板"
        bodyClassName="p-4"
      >
        <div className="relative mb-3 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              setKeyword(event.target.value)
            }
            placeholder="搜预案编号、路线、步骤或广播词"
            aria-label="检索预案原文"
            className="h-10 pl-9 text-[15px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={campusFilter}
            onValueChange={(value: string) => {
              setCampusFilter(value);
              setBuildingFilter('all');
              setTypeFilter('all');
            }}
          >
            <SelectTrigger className="h-8 w-[150px] text-xs">
              <SelectValue placeholder="全部校区" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部校区</SelectItem>
              {scopedCampuses.map((campus) => (
                <SelectItem key={campus.id} value={campus.id}>
                  {campus.shortName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={buildingFilter}
            onValueChange={(value: string) => setBuildingFilter(value)}
          >
            <SelectTrigger className="h-8 w-[160px] text-xs">
              <SelectValue placeholder="全部楼栋" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部楼栋</SelectItem>
              {buildingOptions.map((building) => (
                <SelectItem key={building} value={building}>
                  {building}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant={typeFilter === 'all' ? 'default' : 'outline'}
              aria-pressed={typeFilter === 'all'}
              onClick={() => setTypeFilter('all')}
            >
              全部类型
            </Button>
            {typeOptions.map((type) => (
              <Button
                key={type}
                size="sm"
                variant={typeFilter === type ? 'default' : 'outline'}
                aria-pressed={typeFilter === type}
                onClick={() => setTypeFilter(type)}
              >
                {TYPE_LABELS[type]}
              </Button>
            ))}
          </div>

          <span className="ml-auto text-[11px] text-muted-foreground tnum">
            {filteredPlans.length} / {campusPlans.length} 条预案
          </span>
        </div>
      </Panel>

      {filteredPlans.length === 0 ? (
        <Panel title="预案知识库" bodyClassName="p-0">
          <EmptyState
            title="没有匹配的预案"
            description="当前筛选条件下没有预案条目。可以放宽楼栋或事件类型，或者回到「全部类型」查看全部预案。"
            icon={<Inbox className="size-4" />}
            action={
              <Button variant="outline" size="sm" onClick={resetFilters}>
                重置筛选条件
              </Button>
            }
          />
        </Panel>
      ) : (
        <Accordion
          type="multiple"
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          {filteredPlans.map((plan) => (
            <AccordionItem
              key={plan.id}
              value={plan.id}
              className="px-4 transition-colors duration-150 hover:bg-accent/20"
            >
              <AccordionTrigger className="py-3">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground tnum">
                    {plan.id}
                  </span>
                  <span className="truncate text-[13px] font-medium">
                    {plan.title}
                  </span>
                  <span className="rounded-sm border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                    {plan.buildingName}
                  </span>
                  <TypeTag type={plan.type} />
                  <span className="ml-auto text-[11px] text-muted-foreground tnum">
                    {campusName(plan.campusId)}
                  </span>
                </div>
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Navigation className="size-3.5" />
                      疏散路线
                    </p>
                    <ol className="mt-2 space-y-1.5">
                      {plan.route.map((step, index) => (
                        <li
                          key={step}
                          className="flex gap-2 text-[12px] leading-relaxed"
                        >
                          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-border bg-muted/60 text-[10px] text-muted-foreground tnum">
                            {index + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>

                    <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <MapPin className="size-3.5" />
                      集合点
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {plan.assemblyPoints.map((point) => (
                        <li
                          key={point}
                          className="rounded-sm border border-border bg-background/40 px-2 py-1 text-[12px]"
                        >
                          {point}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Phone className="size-3.5" />
                      联系人
                    </p>
                    <ul className="mt-1.5 divide-y divide-border rounded-sm border border-border">
                      {plan.contacts.map((contact) => (
                        <li
                          key={`${contact.name}-${contact.phone}`}
                          className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 text-[12px]"
                        >
                          <span className="font-medium">{contact.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {contact.role}
                          </span>
                          <a
                            href={`tel:${contact.phone}`}
                            className="ml-auto font-mono text-[11px] text-primary tnum hover:underline"
                          >
                            {contact.phone}
                          </a>
                        </li>
                      ))}
                    </ul>

                    <p className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Volume2 className="size-3.5" />
                      广播模板
                    </p>
                    <p className="mt-1.5 rounded-sm border border-border bg-muted/40 p-3 font-mono text-[12px] leading-relaxed">
                      {plan.broadcast}
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    处置步骤
                  </p>
                  <ol className="mt-1.5 grid gap-1.5 md:grid-cols-2">
                    {plan.steps.map((step, index) => (
                      <li
                        key={step}
                        className="flex gap-2 text-[12px] leading-relaxed"
                      >
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-sm border border-border bg-muted/60 text-[10px] text-muted-foreground tnum">
                          {index + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
                  <span className="rounded-sm border border-border bg-muted/50 px-1.5 py-0.5">
                    引用来源：预案条目 <span className="font-mono tnum">{plan.id}</span>
                  </span>
                  <span className="tnum">最近更新 {formatDateTime(plan.updatedAt)}</span>
                </p>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
  );
};

export default PlansTab;
