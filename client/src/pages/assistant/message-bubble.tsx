import React from 'react';
import { CircleAlert, RotateCcw, Sparkles } from 'lucide-react';

import { Markdown } from '@/components/ui/markdown';
import { Button } from '@/components/ui/button';

import { CitationChips } from './citations';
import type { ChatMessage } from './use-assistant-chat';

const StreamingDots: React.FC = () => (
  <span className="inline-flex items-center gap-1 py-1" aria-label="正在生成">
    {[0, 1, 2].map((index) => (
      <span
        key={index}
        className="size-1.5 animate-pulse rounded-full bg-primary/70"
        style={{ animationDelay: `${index * 160}ms` }}
      />
    ))}
  </span>
);

const AssistantBubble: React.FC<{
  message: ChatMessage;
  onRetry: (messageId: string) => void;
}> = ({ message, onRetry }) => {
  const streaming = message.status === 'streaming';
  const hasContent = message.content.trim().length > 0;

  return (
    <div className="rise flex gap-2.5">
      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-primary/10 text-primary">
        <Sparkles className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 space-y-2">
        <div className="rounded-lg rounded-tl-sm border border-border bg-muted/25 px-3.5 py-2.5">
          {hasContent ? (
            <Markdown className="prose-sm max-w-none prose-invert text-[13px] leading-relaxed prose-headings:font-display prose-headings:text-[15px] prose-headings:font-semibold prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-strong:text-foreground prose-code:rounded-sm prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:text-[12px] prose-code:font-normal prose-code:text-primary prose-code:before:content-none prose-code:after:content-none prose-a:text-primary">
              {message.content}
            </Markdown>
          ) : null}

          {streaming && hasContent ? (
            <span className="ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 animate-pulse bg-primary align-middle" />
          ) : null}

          {streaming && !hasContent ? <StreamingDots /> : null}

          {!streaming && !hasContent && message.status === 'done' ? (
            <p className="text-[12px] text-muted-foreground">本次未生成内容。</p>
          ) : null}

          {message.status === 'error' ? (
            <div className="flex flex-wrap items-center gap-2 rounded-sm border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] text-destructive">
              <CircleAlert className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 break-words">
                {message.error ?? '助手响应失败，请重试'}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 gap-1 border-destructive/40 px-2 text-[11px] text-destructive"
                onClick={() => onRetry(message.id)}
              >
                <RotateCcw className="size-3" />
                重试
              </Button>
            </div>
          ) : null}
        </div>

        {message.stopped ? (
          <p className="text-[10px] text-muted-foreground">已停止生成</p>
        ) : null}

        <CitationChips citations={message.citations} />
      </div>
    </div>
  );
};

export const MessageBubble: React.FC<{
  message: ChatMessage;
  onRetry: (messageId: string) => void;
}> = ({ message, onRetry }) => {
  if (message.role === 'user') {
    return (
      <div className="rise flex justify-end">
        <div className="max-w-[86%] whitespace-pre-wrap break-words rounded-lg rounded-br-sm border border-primary/30 bg-primary/[0.09] px-3.5 py-2.5 text-[13px] leading-relaxed">
          {message.content}
        </div>
      </div>
    );
  }

  return <AssistantBubble message={message} onRetry={onRetry} />;
};
