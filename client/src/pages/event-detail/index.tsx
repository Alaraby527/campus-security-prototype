import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, FileQuestion, ShieldCheck } from 'lucide-react';

import { EventSnapshot } from '@/components/security/event-snapshot';
import { LevelBadge, StatusBadge, TypeTag } from '@/components/security/badges';
import { FieldTasks } from '@/components/security/field-tasks';
import { EmptyState, PageHeader, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/app-store';
import { TYPE_LABELS } from '@/store/labels';

import { ActionsPanel } from './actions';
import { DisposalRecordPanel } from './disposal-record';
import { EmergencyCallCard } from './emergency-call-card';
import { EvidencePanel } from './evidence';
import { RecognitionTracePanel } from './recognition-trace';
import { dateTimeOf, detectionToneOf } from './helpers';
import {
  ContactsPanel,
  CrowdBaselinePanel,
  DispatchPanel,
  PlanPanel,
  SensorPanel,
  VlmPanel,
} from './side-panels';
import { StatusFlowPanel } from './status-flow';
import { TimelinePanel } from './timeline';

const EventDetailPage: React.FC = () => {
  const { eventId } = useParams<{ eventId: string }>();
  const { eventById, state, currentUser } = useAppStore();
  const backPath = currentUser?.role === 'patrol' ? '/mobile' : '/alerts';
  const backLabel = currentUser?.role === 'patrol' ? '返回我的任务' : '返回告警中心';
  const location = useLocation();
  const navigate = useNavigate();
  const canGoBack = location.key !== 'default';
  const event = eventId ? eventById(eventId) : undefined;
  const [privacyMask, setPrivacyMask] = useState(true);

  if (!event) {
    return (
      <div className="space-y-5 rise">
        <PageHeader
          title="事件详情"
          description={eventId ? `未找到编号 ${eventId} 的事件` : '缺少事件编号'}
        />
        <Panel>
          <EmptyState
            title="事件不存在或已归档"
            description="该事件可能已被重置演示数据删除，请返回告警中心重新选择。"
            icon={<FileQuestion className="size-4" />}
            action={
              <Button asChild size="sm">
                <Link to={backPath}>{backLabel}</Link>
              </Button>
            }
          />
        </Panel>
      </div>
    );
  }

  const detection = {
    label: TYPE_LABELS[event.type],
    tone: detectionToneOf(event.type),
    confidence: event.confidence,
  };
  const isLive =
    event.status === 'pending' ||
    event.status === 'observing' ||
    event.status === 'dispatched';

  return (
    <div className="min-w-0 space-y-4 rise sm:space-y-5">
      <PageHeader
        title="事件详情"
        description={`${event.id} · ${event.buildingName} ${event.floor} ${event.areaName} · 触发于 ${dateTimeOf(
          event.createdAt,
        )}`}
      >
        <TypeTag type={event.type} />
        <LevelBadge level={event.level} compact />
        <StatusBadge status={event.status} />
        {canGoBack ? (
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft />
            返回上一页
          </Button>
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link to={backPath}>
              <ArrowLeft />
              {backLabel}
            </Link>
          </Button>
        )}
      </PageHeader>

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Panel
            title="现场画面"
            subtitle={event.source}
            extra={
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-muted-foreground">
                  {isLive ? (
                    <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-status-l3" />
                  ) : null}
                  {isLive ? '实时回传' : '证据定格'}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-[12px]"
                  aria-pressed={privacyMask}
                  onClick={() => setPrivacyMask((value) => !value)}
                >
                  {privacyMask ? (
                    <ShieldCheck className="size-3.5" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                  {privacyMask ? '隐私遮罩已开' : '显示原始画面'}
                </Button>
              </div>
            }
          >
            <div className="p-4">
              <EventSnapshot
                event={event}
                detection={detection}
                timestamp={dateTimeOf(event.updatedAt)}
                live={isLive}
                privacyMask={privacyMask}
                className="h-[280px] w-full"
              />

              <dl className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
                <div>
                  <dt className="text-muted-foreground">位置 / 楼层</dt>
                  <dd className="mt-0.5 text-[12px]">
                    {event.buildingName} · {event.floor} · {event.areaName}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">AI 置信度</dt>
                  <dd className="mt-0.5 text-[12px] tnum">
                    {event.confidence.toFixed(2)}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-muted-foreground">触发原因</dt>
                  <dd className="mt-0.5 text-[12px] leading-relaxed">
                    {event.triggerReason}
                  </dd>
                </div>
                {typeof event.density === 'number' ? (
                  <div>
                    <dt className="text-muted-foreground">人群密度</dt>
                    <dd className="mt-0.5 text-[12px] tnum">
                      {event.density} 人/㎡
                    </dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-muted-foreground">识别来源</dt>
                  <dd className="mt-0.5 truncate text-[12px]">{event.source}</dd>
                </div>
              </dl>
            </div>
          </Panel>

          <RecognitionTracePanel event={event} />
          <TimelinePanel event={event} />
          <FieldTasks eventId={event.id} />
          <EvidencePanel event={event} privacyMask={privacyMask} />
          <DisposalRecordPanel event={event} />
        </div>

        <aside className="min-w-0 space-y-4">
          <EmergencyCallCard
            event={event}
            canCancel={currentUser?.role === 'safety' || currentUser?.role === 'ops'}
          />
          <StatusFlowPanel status={event.status} />
          <ActionsPanel event={event} />
          <DispatchPanel event={event} />
          <ContactsPanel event={event} />
          <CrowdBaselinePanel event={event} />
          <SensorPanel sensors={event.sensors} />
          <VlmPanel event={event} />
          <PlanPanel event={event} plans={state.plans} />
        </aside>
      </div>
    </div>
  );
};

export default EventDetailPage;
