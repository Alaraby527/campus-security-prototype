import { useCallback, useRef, useState } from 'react';
import { capabilityClient } from '@lark-apaas/client-toolkit';
import { toast } from 'sonner';

import type { CampusSecurityAiAssistantOneInput } from '@shared/plugin-types';

import {
  PLUGIN_ACTION_KEY,
  PLUGIN_INSTANCE_ID,
  buildPrompt,
  type AssistantRequestContext,
  type Citation,
} from './assistant-context';

export type ChatRole = 'user' | 'assistant';
export type ChatStatus = 'streaming' | 'done' | 'error';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  status: ChatStatus;
  error?: string;
  stopped?: boolean;
  citations: Citation[];
  question: string;
  context: AssistantRequestContext;
}

export interface AssistantChat {
  messages: ChatMessage[];
  isStreaming: boolean;
  send: (question: string, context: AssistantRequestContext) => void;
  stop: () => void;
  retry: (messageId: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const hasAsyncIterator = (value: unknown): value is AsyncIterable<unknown> =>
  isRecord(value) && Symbol.asyncIterator in value;

const readChunkText = (chunk: unknown): string => {
  if (typeof chunk === 'string') return chunk;
  if (!isRecord(chunk)) return '';
  const content = chunk.content;
  if (typeof content === 'string') return content;
  const response = chunk.response;
  return typeof response === 'string' ? response : '';
};

/** 插件可能直接返回流，也可能返回 { output: 流 }，取流前统一归一化。 */
const toChunkStream = async (
  raw: unknown,
): Promise<AsyncIterable<unknown> | null> => {
  let value: unknown = raw;
  if (isRecord(value) && typeof value.then === 'function') {
    value = await value;
  }
  if (hasAsyncIterator(value)) return value;
  if (isRecord(value) && 'output' in value) {
    const inner = value.output;
    if (isRecord(inner) && typeof inner.then === 'function') {
      const resolved: unknown = await inner;
      if (hasAsyncIterator(resolved)) return resolved;
      return null;
    }
    if (hasAsyncIterator(inner)) return inner;
  }
  return null;
};

const readErrorMessage = (error: unknown): string => {
  if (error instanceof Error && error.message.trim()) return error.message;
  return '助手服务暂时不可用';
};

export const useAssistantChat = (): AssistantChat => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const runningRef = useRef(false);
  const cancelRef = useRef(false);
  const seqRef = useRef(0);

  const nextId = (prefix: string): string => {
    seqRef.current += 1;
    return `${prefix}-${seqRef.current}`;
  };

  const startStream = useCallback(
    async (
      question: string,
      context: AssistantRequestContext,
    ): Promise<void> => {
      if (runningRef.current) return;
      runningRef.current = true;
      cancelRef.current = false;
      setIsStreaming(true);

      const assistantId = nextId('assistant');
      const placeholder: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        status: 'streaming',
        citations: context.citations,
        question,
        context,
      };
      setMessages((prev) => [...prev, placeholder]);

      const input: CampusSecurityAiAssistantOneInput = {
        user_question: buildPrompt(
          question,
          context.alertData,
          context.knowledgeSummary,
        ),
        alert_data: context.alertData,
        knowledge_summary: context.knowledgeSummary,
      };

      let collected = '';

      try {
        const raw: unknown = capabilityClient
          .load(PLUGIN_INSTANCE_ID)
          .callStream(PLUGIN_ACTION_KEY, input);
        const stream = await toChunkStream(raw);
        if (!stream) {
          throw new Error('助手服务返回了无法识别的数据流');
        }

        for await (const chunk of stream) {
          if (cancelRef.current) break;
          const text = readChunkText(chunk);
          if (!text) continue;
          collected += text;
          setMessages((prev) =>
            prev.map((message) =>
              message.id === assistantId
                ? { ...message, content: collected }
                : message,
            ),
          );
        }

        const stopped = cancelRef.current;
        if (!stopped && collected.trim().length === 0) {
          throw new Error('助手未返回内容，请重试');
        }
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId
              ? { ...message, status: 'done', stopped, content: collected }
              : message,
          ),
        );
      } catch (error) {
        const message = readErrorMessage(error);
        setMessages((prev) =>
          prev.map((item) =>
            item.id === assistantId
              ? { ...item, status: 'error', error: message, content: collected }
              : item,
          ),
        );
        toast.error('助手响应失败', {
          description: `${message}，可在消息气泡内重试`,
        });
      } finally {
        runningRef.current = false;
        cancelRef.current = false;
        setIsStreaming(false);
      }
    },
    [],
  );

  const send = useCallback(
    (question: string, context: AssistantRequestContext): void => {
      const trimmed = question.trim();
      if (!trimmed) return;
      if (runningRef.current) {
        toast.error('当前回答仍在生成', {
          description: '请先点击「停止生成」或等待本次回答完成',
        });
        return;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: nextId('user'),
          role: 'user',
          content: trimmed,
          status: 'done',
          citations: [],
          question: trimmed,
          context,
        },
      ]);
      void startStream(trimmed, context);
    },
    [startStream],
  );

  const stop = useCallback((): void => {
    if (!runningRef.current) return;
    cancelRef.current = true;
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((message) =>
        message.status === 'streaming'
          ? { ...message, status: 'done', stopped: true }
          : message,
      ),
    );
  }, []);

  const retry = useCallback(
    (messageId: string): void => {
      if (runningRef.current) {
        toast.error('当前回答仍在生成', {
          description: '请先停止本次生成再重试',
        });
        return;
      }
      const target = messages.find((message) => message.id === messageId);
      if (!target) return;
      setMessages((prev) => prev.filter((message) => message.id !== messageId));
      void startStream(target.question, target.context);
    },
    [messages, startStream],
  );

  return { messages, isStreaming, send, stop, retry };
};
