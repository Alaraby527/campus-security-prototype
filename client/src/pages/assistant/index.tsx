import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';

import { LevelBadge } from '@/components/security/badges';
import { PageHeader, Panel } from '@/components/security/page-header';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';
import type { EventStatus } from '@/store/types';

import {
  buildAlertData,
  buildCitations,
  buildKnowledgeSummary,
  buildPlanScope,
} from './assistant-context';
import { AssistantWelcome } from './assistant-welcome';
import { Composer } from './composer';
import { ContextPanel } from './context-panel';
import { MessageBubble } from './message-bubble';
import { SuggestedTaskChips } from './suggested-tasks';
import { useAssistantChat } from './use-assistant-chat';

const ACTIVE_STATUSES: EventStatus[] = ['pending', 'observing', 'dispatched'];

const AssistantPage: React.FC = () => {
  const { visibleEvents, campuses, state } = useAppStore();
  const { messages, isStreaming, send, stop, retry } = useAssistantChat();
  const [question, setQuestion] = useState('');
  const [searchParams] = useSearchParams();
  const [selectedEventId, setSelectedEventId] = useState<string | null>(
    () => searchParams.get('event'),
  );
  const [contextOpen, setContextOpen] = useState<boolean>(
    () => typeof window === 'undefined' || window.innerWidth >= 1024,
  );
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const activeEvents = useMemo(
    () =>
      visibleEvents
        .filter((event) => ACTIVE_STATUSES.includes(event.status))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    [visibleEvents],
  );

  const selectedEvent = useMemo(
    () =>
      activeEvents.find((event) => event.id === selectedEventId) ??
      state.events.find((event) => event.id === selectedEventId) ??
      null,
    [activeEvents, selectedEventId, state.events],
  );

  const recentEvents = useMemo(
    () =>
      [...visibleEvents]
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
        .slice(0, 5),
    [visibleEvents],
  );

  const scopePlans = useMemo(
    () => buildPlanScope(state.plans, selectedEvent),
    [state.plans, selectedEvent],
  );

  const alertData = useMemo(
    () =>
      buildAlertData({
        selected: selectedEvent,
        recent: recentEvents,
        campuses,
      }),
    [selectedEvent, recentEvents, campuses],
  );

  const knowledgeSummary = useMemo(
    () => buildKnowledgeSummary(state.plans, campuses),
    [state.plans, campuses],
  );

  const citations = useMemo(
    () => buildCitations(selectedEvent, scopePlans),
    [selectedEvent, scopePlans],
  );

  const lastCitations = useMemo(() => {
    const lastAssistant = [...messages]
      .reverse()
      .find((message) => message.role === 'assistant');
    return lastAssistant?.citations ?? citations;
  }, [messages, citations]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages]);

  const submit = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;
      send(trimmed, {
        eventId: selectedEvent?.id ?? null,
        alertData,
        knowledgeSummary,
        citations,
      });
      setQuestion('');
    },
    [alertData, citations, isStreaming, knowledgeSummary, selectedEvent, send],
  );

  const handleSelectEvent = (value: string) => {
    setSelectedEventId(value === 'none' ? null : value);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="智能助手"
        description="值班长助手基于当前事件与预案知识库作答：结论先行、给出处置步骤、标注引用编号。"
      >
        <Select
          value={selectedEvent?.id ?? 'none'}
          onValueChange={handleSelectEvent}
        >
          <SelectTrigger
            size="sm"
            className="w-[220px] text-xs sm:w-[300px]"
            aria-label="选择关联事件"
          >
            <SelectValue placeholder="不关联事件" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">不关联事件</SelectItem>
            {(selectedEvent && !activeEvents.includes(selectedEvent)
              ? [selectedEvent, ...activeEvents]
              : activeEvents
            ).map((event) => (
              <SelectItem key={event.id} value={event.id}>
                <span className="flex items-center gap-2">
                  <LevelBadge level={event.level} compact />
                  <span className="truncate text-xs">
                    {event.buildingName} · {event.areaName}
                  </span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => setContextOpen((prev) => !prev)}
          aria-label={contextOpen ? '收起上下文面板' : '展开上下文面板'}
        >
          {contextOpen ? (
            <PanelRightClose className="size-3.5" />
          ) : (
            <PanelRightOpen className="size-3.5" />
          )}
          {contextOpen ? '收起上下文' : '上下文'}
        </Button>
      </PageHeader>

      <div
        className={cn(
          'grid gap-4',
          contextOpen
            ? 'lg:grid-cols-[minmax(0,1fr)_320px]'
            : 'lg:grid-cols-1',
        )}
      >
        <Panel
          title="对话"
          subtitle="值班长助手 · 演示模式（本地知识库） · 流式回答"
          className="h-[68vh] min-h-[440px] lg:h-[calc(100vh-15rem)]"
          bodyClassName="flex min-h-0 flex-col"
          extra={
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-[10px]',
                isStreaming
                  ? 'border-status-l2/40 bg-status-l2/10 text-status-l2'
                  : 'border-border bg-muted/40 text-muted-foreground',
              )}
            >
              <span
                className={cn(
                  'size-1.5 rounded-full',
                  isStreaming
                    ? 'animate-pulse bg-status-l2'
                    : 'bg-status-online',
                )}
              />
              {isStreaming ? '生成中' : '就绪'}
            </span>
          }
        >
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          >
            {messages.length === 0 ? (
              <AssistantWelcome
                onPick={submit}
                disabled={isStreaming}
                planCount={state.plans.length}
              />
            ) : (
              <div className="space-y-5">
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    onRetry={retry}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="shrink-0 space-y-2 border-t border-border px-4 py-3">
            <SuggestedTaskChips onPick={submit} disabled={isStreaming} />
            <Composer
              value={question}
              onChange={setQuestion}
              onSubmit={() => submit(question)}
              onStop={stop}
              streaming={isStreaming}
              placeholder={
                selectedEvent
                  ? `就 ${selectedEvent.id} 提问，Enter 发送，Shift + Enter 换行`
                  : '输入问题，Enter 发送，Shift + Enter 换行'
              }
            />
            <p className="flex items-center justify-end gap-2 text-[10px] text-muted-foreground/80">
              <span className="tnum">
                上下文 {alertData.length + knowledgeSummary.length} 字符
              </span>
            </p>
          </div>
        </Panel>

        {contextOpen ? (
          <ContextPanel
            event={selectedEvent}
            scopePlans={scopePlans}
            allPlansCount={state.plans.length}
            citations={lastCitations}
            alertChars={alertData.length}
            knowledgeChars={knowledgeSummary.length}
            onCollapse={() => setContextOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
};

export default AssistantPage;
