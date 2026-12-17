import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import type { AssistantRequestContext, Citation } from './assistant-context';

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

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 演示模式不调用外部大模型：基于传入的事件数据与预案知识库，
 * 按「结论 → 依据 → 处置步骤 → 引用」拼出一段本地回答。
 */
const buildLocalAnswer = (
  question: string,
  context: AssistantRequestContext,
): string => {
  const eventLines = context.alertData
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);
  const planBlocks = context.knowledgeSummary
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .slice(0, 2);
  const citeLine =
    context.citations.map((c) => `${c.label}（${c.id}）`).join('、') ||
    '暂无匹配的预案条目';

  const lines: string[] = [];
  lines.push(
    `【结论】针对「${question}」，${context.eventId ? `建议先围绕关联事件 ${context.eventId} 完成确认、广播与派单` : '建议先核对近期事件，再按预案完成确认、广播与派单'}。`,
  );
  lines.push(
    '（演示模式：回答基于本地事件数据与预案知识库生成，未连接外部大模型。）',
  );
  if (eventLines.length > 0) {
    lines.push('', context.eventId ? '【关联事件】' : '【近期事件】', ...eventLines);
  }
  if (planBlocks.length > 0) {
    lines.push('', '【预案依据】', ...planBlocks);
  }
  lines.push(
    '',
    '【建议处置步骤】',
    '1. 在告警中心核对事件等级、位置与 VLM 复核结论，必要时选择误报并记录原因。',
    '2. 确认后一键播报对应楼栋广播词，并派单给同校区最近的在线巡检保安。',
    '3. 在事件详情跟踪到场打卡、拍照/语音回传与处置节点，确认安全后消警归档。',
    '',
    `【引用】${citeLine}`,
  );
  return lines.join('\n');
};

const STORAGE_KEY = 'campus-assistant-messages-v1';

const loadMessages = (): ChatMessage[] => {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as ChatMessage[]).map((message) => ({
      ...message,
      status: message.status === 'streaming' ? 'done' : message.status,
    }));
  } catch {
    return [];
  }
};

export const useAssistantChat = (): AssistantChat => {
  const [messages, setMessages] = useState<ChatMessage[]>(loadMessages);
  const [isStreaming, setIsStreaming] = useState(false);
  const runningRef = useRef(false);
  const cancelRef = useRef(false);
  const seqRef = useRef(messages.length);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // 存储不可用时忽略，对话仍在内存中保留
    }
  }, [messages]);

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

      let collected = '';
      try {
        const answer = buildLocalAnswer(question, context);
        for (const char of answer) {
          if (cancelRef.current) break;
          collected += char;
          setMessages((prev) =>
            prev.map((message) =>
              message.id === assistantId
                ? { ...message, content: collected }
                : message,
            ),
          );
          await sleep(8);
        }

        const stopped = cancelRef.current;
        setMessages((prev) =>
          prev.map((message) =>
            message.id === assistantId
              ? { ...message, status: 'done', stopped, content: collected }
              : message,
          ),
        );
      } catch (error) {
        const message =
          error instanceof Error && error.message.trim()
            ? error.message
            : '助手服务暂时不可用';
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
