import React, { useMemo, useState } from 'react';
import {
  Cctv,
  ClipboardList,
  Search,
  Radio,
  TriangleAlert,
} from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MetricCard } from '@/components/security/metric-card';
import { PageHeader, Panel } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';
import type { DeviceStatus, SecurityDevice } from '@/store/types';

import { AnomalyBanner } from './anomaly-banner';
import { DeviceList } from './device-list';
import {
  DEVICE_GROUPS,
  DEVICE_STATUS_LABELS,
  isAbnormal,
  isDeviceGroupValue,
  isDeviceStatusValue,
  type DeviceGroupKey,
} from './utils';

type GroupFilter = 'all' | DeviceGroupKey;
type StatusFilter = 'all' | DeviceStatus;

const DevicesPage: React.FC = () => {
  const {
    state,
    campuses,
    activeCampus,
    setActiveCampus,
    createWorkOrder,
    resolveWorkOrder,
  } = useAppStore();
  const [group, setGroup] = useState<GroupFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [keyword, setKeyword] = useState<string>('');

  const campusDevices = useMemo<SecurityDevice[]>(() => {
    if (state.activeCampusId === 'all') return state.devices;
    return state.devices.filter(
      (device) => device.campusId === state.activeCampusId,
    );
  }, [state.devices, state.activeCampusId]);

  const normalizedKeyword: string = keyword.trim().toLowerCase();

  const filteredDevices = useMemo<SecurityDevice[]>(
    () =>
      campusDevices.filter((device) => {
        if (group !== 'all') {
          const matched = DEVICE_GROUPS.find((item) => item.key === group);
          if (!matched || !matched.types.includes(device.type)) return false;
        }
        if (status !== 'all' && device.status !== status) return false;
        if (normalizedKeyword) {
          const campus = campuses.find((item) => item.id === device.campusId);
          const building = campus?.buildings.find(
            (item) => item.id === device.buildingId,
          );
          const haystack: string = [
            device.code,
            device.name,
            device.areaName,
            campus?.shortName ?? '',
            campus?.name ?? '',
            building?.name ?? '',
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(normalizedKeyword)) return false;
        }
        return true;
      }),
    [campusDevices, group, status, normalizedKeyword, campuses],
  );

  const onlineCount: number = campusDevices.filter(
    (device) => device.status === 'online',
  ).length;
  const offlineCount: number = campusDevices.filter(
    (device) => device.status === 'offline',
  ).length;
  const occludedCount: number = campusDevices.filter(
    (device) => device.status === 'occluded',
  ).length;
  const anomalyCount: number = campusDevices.filter((device) =>
    isAbnormal(device.status),
  ).length;
  const pendingWorkOrders: number = campusDevices.filter(
    (device) => device.workOrder && device.workOrder.status !== 'done',
  ).length;
  const processingWorkOrders: number = campusDevices.filter(
    (device) => device.workOrder?.status === 'processing',
  ).length;
  const noWorkOrderCount: number = campusDevices.filter(
    (device) => isAbnormal(device.status) && !device.workOrder,
  ).length;
  const onlineRate: string = campusDevices.length
    ? ((onlineCount / campusDevices.length) * 100).toFixed(1)
    : '0.0';

  const countByGroup = (key: GroupFilter): number => {
    if (key === 'all') return campusDevices.length;
    const matched = DEVICE_GROUPS.find((item) => item.key === key);
    if (!matched) return 0;
    return campusDevices.filter((device) => matched.types.includes(device.type))
      .length;
  };

  const resetFilters = () => {
    setGroup('all');
    setStatus('all');
    setKeyword('');
  };

  const handleCreateWorkOrder = (deviceId: string) => {
    const device = state.devices.find((item) => item.id === deviceId);
    createWorkOrder(deviceId);
    toast.success(`已创建运维工单${device ? ` · ${device.code}` : ''}`, {
      description: '运维组将按片区安排上站处理，工单状态可在本页跟进。',
    });
  };

  const handleResolveWorkOrder = (deviceId: string) => {
    const device = state.devices.find((item) => item.id === deviceId);
    resolveWorkOrder(deviceId);
    toast.success(`工单已标记完成${device ? ` · ${device.code}` : ''}`, {
      description: '如需复核设备在线状态，可再次巡检并重新建单。',
    });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="设备管理"
        description="摄像头、烟感温感与广播声光设备的在线状态、异常汇总与运维工单。"
      >
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="flex size-1.5 rounded-full bg-status-online" />
          数据范围：{activeCampus ? activeCampus.shortName : '全部校区'}
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="接入设备总数"
          value={campusDevices.length}
          unit="台"
          hint={activeCampus ? activeCampus.shortName : '全部校区'}
          icon={<Cctv className="size-3.5" />}
        />
        <MetricCard
          label="设备在线率"
          value={onlineRate}
          unit="%"
          hint={`${onlineCount} / ${campusDevices.length} 台在线`}
          icon={<Radio className="size-3.5" />}
          accent
        />
        <MetricCard
          label="异常设备"
          value={anomalyCount}
          unit="台"
          hint={`${offlineCount} 台离线 · ${occludedCount} 台遮挡`}
          tone={anomalyCount > 0 ? 'danger' : 'success'}
          icon={<TriangleAlert className="size-3.5" />}
        />
        <MetricCard
          label="待处理工单"
          value={pendingWorkOrders}
          tone={pendingWorkOrders > 0 ? 'warning' : 'success'}
          unit="单"
          hint={
            noWorkOrderCount > 0
              ? `其中 ${processingWorkOrders} 单处理中 · 另有 ${noWorkOrderCount} 台异常待建单`
              : `其中 ${processingWorkOrders} 单处理中`
          }
          icon={<ClipboardList className="size-3.5" />}
        />
      </div>

      <AnomalyBanner devices={campusDevices} />

      <Panel
        title="设备清单"
        subtitle="按类型分组查看，可叠加校区、状态与关键词筛选"
        extra={
          <span className="text-[11px] text-muted-foreground tnum">
            {filteredDevices.length} / {campusDevices.length} 台
          </span>
        }
      >
        <Tabs
          value={group}
          onValueChange={(value: string) => {
            if (isDeviceGroupValue(value)) setGroup(value);
          }}
        >
          <div className="border-b border-border px-4">
            <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-none bg-transparent p-0">
              <TabsTrigger
                value="all"
                className="h-9 flex-none rounded-none border-b-2 border-transparent px-3 text-[12px] text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                全部
                <span className="tnum text-[10px]">{countByGroup('all')}</span>
              </TabsTrigger>
              {DEVICE_GROUPS.map((item) => (
                <TabsTrigger
                  key={item.key}
                  value={item.key}
                  className="h-9 flex-none rounded-none border-b-2 border-transparent px-3 text-[12px] text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
                >
                  {item.label}
                  <span className="tnum text-[10px]">
                    {countByGroup(item.key)}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>

        <div className="grid grid-cols-2 gap-2 border-b border-border px-4 py-3 sm:flex sm:flex-wrap sm:items-center">
          <Select
            value={state.activeCampusId}
            onValueChange={(value: string) => setActiveCampus(value)}
          >
            <SelectTrigger size="sm" className="w-full sm:w-[136px]" aria-label="筛选校区">
              <SelectValue placeholder="全部校区" />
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
            value={status}
            onValueChange={(value: string) => {
              if (isDeviceStatusValue(value)) setStatus(value);
            }}
          >
            <SelectTrigger size="sm" className="w-full sm:w-[124px]" aria-label="筛选设备状态">
              <SelectValue placeholder="全部状态" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              <SelectItem value="online">{DEVICE_STATUS_LABELS.online}</SelectItem>
              <SelectItem value="offline">
                {DEVICE_STATUS_LABELS.offline}
              </SelectItem>
              <SelectItem value="occluded">
                {DEVICE_STATUS_LABELS.occluded}
              </SelectItem>
            </SelectContent>
          </Select>

          <div className="relative col-span-2 min-w-0 sm:min-w-[180px] sm:flex-1 sm:max-w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setKeyword(event.target.value)
              }
              placeholder="搜索编号 / 名称 / 区域"
              aria-label="搜索设备"
              className="h-8 pl-8 text-xs"
            />
          </div>

          {group !== 'all' || status !== 'all' || keyword ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetFilters}
              className="col-span-2 h-8 px-2 text-[11px] text-muted-foreground sm:col-span-1 sm:h-7"
            >
              清空筛选
            </Button>
          ) : null}
        </div>

        <DeviceList
          devices={filteredDevices}
          campuses={campuses}
          onCreateWorkOrder={handleCreateWorkOrder}
          onResolveWorkOrder={handleResolveWorkOrder}
          onResetFilters={resetFilters}
        />
      </Panel>
    </div>
  );
};

export default DevicesPage;
