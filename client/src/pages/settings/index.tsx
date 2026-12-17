import React, { useCallback, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader } from '@/components/security/page-header';
import { useAppStore } from '@/store/app-store';

import { CampusesTab } from './campuses-tab';
import { DangerZone } from './danger-zone';
import { NotificationTab } from './notification-tab';
import { ThresholdsTab } from './thresholds-tab';
import { UsersTab } from './users-tab';
import { useThresholdDraft } from './use-threshold-draft';

type SettingsTab = 'users' | 'campuses' | 'thresholds' | 'notify';

const isSettingsTab = (value: string): value is SettingsTab =>
  value === 'users' ||
  value === 'campuses' ||
  value === 'thresholds' ||
  value === 'notify';

const TAB_ITEMS: { value: SettingsTab; label: string }[] = [
  { value: 'users', label: '用户与角色' },
  { value: 'campuses', label: '校区与区域' },
  { value: 'thresholds', label: '告警规则阈值' },
  { value: 'notify', label: '通知与升级' },
];

const SAFETY_TABS: SettingsTab[] = ['thresholds', 'notify'];

const SettingsPage: React.FC = () => {
  const { currentUser } = useAppStore();
  const isSafety = currentUser?.role === 'safety';
  const visibleTabs = TAB_ITEMS.filter((item) =>
    isSafety ? SAFETY_TABS.includes(item.value) : true,
  );
  const fallbackTab: SettingsTab = isSafety ? 'thresholds' : 'users';
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: SettingsTab = isSettingsTab(tabParam ?? '')
    ? (tabParam as SettingsTab)
    : fallbackTab;
  const effectiveTab: SettingsTab =
    isSafety && !SAFETY_TABS.includes(tab) ? 'thresholds' : tab;
  const setTab = useCallback(
    (next: SettingsTab): void => {
      const params = new URLSearchParams(searchParams);
      params.set('tab', next);
      setSearchParams(params, { replace: true });
    },
    [searchParams, setSearchParams],
  );
  const thresholdDraft = useThresholdDraft();
  const { errors } = thresholdDraft;

  // 保存失败时，若出错字段不在当前 tab，切到出错的 tab，让就地错误可见
  useEffect(() => {
    const keys = Object.keys(errors);
    if (keys.length === 0) return;
    const notifyKeys = ['escalateSeconds', 'notifyRoles', 'escalateTo'];
    const inNotify = keys.some((key) => notifyKeys.includes(key));
    const inThresholds = keys.some((key) => !notifyKeys.includes(key));
    if (tab === 'thresholds' && !inThresholds && inNotify) setTab('notify');
    else if (tab === 'notify' && !inNotify && inThresholds) setTab('thresholds');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errors]);

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title={isSafety ? '阈值与通知' : '系统管理'}
        description={
          isSafety
            ? '学校安全负责人配置本校告警阈值与通知对象；账号、校区与演示数据由区域安全负责人维护。'
            : '用户与角色、校区与区域、告警规则阈值与通知升级配置。'
        }
      >
        <span className="text-[11px] text-muted-foreground">
          配置保存在当前浏览器本地
        </span>
      </PageHeader>

      <Tabs
        value={effectiveTab}
        onValueChange={(value: string) => {
          if (isSettingsTab(value)) setTab(value);
        }}
        className="gap-4"
      >
        <TabsList className="h-auto w-full justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-transparent p-0">
          {visibleTabs.map((item) => (
            <TabsTrigger
              key={item.value}
              value={item.value}
              className="h-9 flex-none rounded-none border-b-2 border-transparent px-3 text-[12px] text-muted-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {!isSafety ? (
          <>
            <TabsContent value="users">
              <UsersTab />
            </TabsContent>
            <TabsContent value="campuses">
              <CampusesTab />
            </TabsContent>
          </>
        ) : null}
        <TabsContent value="thresholds">
          <ThresholdsTab
            draft={thresholdDraft.draft}
            errors={thresholdDraft.errors}
            dirty={thresholdDraft.isDirty}
            setField={thresholdDraft.setField}
            save={thresholdDraft.save}
            reset={thresholdDraft.reset}
          />
        </TabsContent>
        <TabsContent value="notify">
          <NotificationTab
            draft={thresholdDraft.draft}
            errors={thresholdDraft.errors}
            dirty={thresholdDraft.isDirty}
            setField={thresholdDraft.setField}
            toggleNotifyRole={thresholdDraft.toggleNotifyRole}
            setEscalateTo={thresholdDraft.setEscalateTo}
            save={thresholdDraft.save}
            reset={thresholdDraft.reset}
          />
        </TabsContent>
      </Tabs>

      {!isSafety ? <DangerZone /> : null}
    </div>
  );
};

export default SettingsPage;
