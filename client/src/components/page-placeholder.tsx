import React from 'react';
import { Construction } from 'lucide-react';

import { PageHeader, Panel, EmptyState } from '@/components/security/page-header';

export const PagePlaceholder: React.FC<{
  title: string;
  description: string;
}> = ({ title, description }) => (
  <div className="space-y-5">
    <PageHeader title={title} description={description} />
    <Panel>
      <EmptyState
        icon={<Construction className="size-5" />}
        title="页面正在接入"
        description="该模块正在按设计规范搭建，稍后即可在此查看实时数据与操作。"
      />
    </Panel>
  </div>
);
