import { STATUS_LABELS, TYPE_LABELS } from '@/store/labels';
import type { Campus, EmergencyPlan, SecurityEvent } from '@/store/types';

export const PLUGIN_INSTANCE_ID = 'campus_security_ai_assistant_1';
export const PLUGIN_ACTION_KEY = 'textGenerate';
export const CONTEXT_LIMIT = 2000;

export interface Citation {
  kind: 'event' | 'plan';
  id: string;
  label: string;
  to: string;
}

export interface AssistantRequestContext {
  eventId: string | null;
  alertData: string;
  knowledgeSummary: string;
  citations: Citation[];
}

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatStamp = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
};

export const clip = (text: string, limit: number = CONTEXT_LIMIT): string =>
  text.length <= limit ? text : `${text.slice(0, limit - 1)}…`;

const campusOf = (campuses: Campus[], campusId: string): Campus | undefined =>
  campuses.find((campus) => campus.id === campusId);

const buildEventBlock = (
  event: SecurityEvent,
  campuses: Campus[],
): string => {
  const campus = campusOf(campuses, event.campusId);
  const lines: string[] = [
    `【关联事件 ${event.id}】${event.level}｜${
      STATUS_LABELS[event.status]
    }｜${TYPE_LABELS[event.type]}｜置信度 ${Math.round(event.confidence * 100)}%`,
    `位置：${campus?.name ?? ''} ${event.buildingName} ${event.floor} ${
      event.areaName
    }`,
    `发生时间：${formatStamp(event.createdAt)}`,
    `触发原因：${event.triggerReason}`,
    `识别来源：${event.source}`,
  ];
  if (event.vlm) {
    lines.push(
      `AI 复核：${event.vlm.conclusion}（依据：${event.vlm.basis
        .slice(0, 3)
        .join('、')}）`,
    );
  }
  if (typeof event.density === 'number') {
    lines.push(`人群密度：${event.density} 人/㎡`);
  }
  lines.push(`处置进度：已记录 ${event.timeline.length} 个处置节点`);
  lines.push(`应急广播：${event.broadcastSent ? '已播报' : '未播报'}`);
  if (event.falseAlarmReason) {
    lines.push(`误报标记：${event.falseAlarmReason}`);
  }
  return lines.join('\n');
};

export interface AlertDataInput {
  selected: SecurityEvent | null;
  recent: SecurityEvent[];
  campuses: Campus[];
}

export const buildAlertData = ({
  selected,
  recent,
  campuses,
}: AlertDataInput): string => {
  const parts: string[] = [];
  parts.push(
    selected
      ? buildEventBlock(selected, campuses)
      : '【关联事件】学校安全负责人未指定具体事件，请结合下方近期事件与预案知识库作答，涉及具体事件时必须指出编号。',
  );

  if (recent.length > 0) {
    const lines = recent.slice(0, 5).map((event) => {
      const campus = campusOf(campuses, event.campusId);
      return `- ${event.id}｜${event.level}｜${
        STATUS_LABELS[event.status]
      }｜${campus?.shortName ?? ''}${event.buildingName} ${
        event.areaName
      }｜${event.triggerReason}`;
    });
    parts.push(`【近 5 条事件】\n${lines.join('\n')}`);
  }

  return clip(parts.join('\n\n'));
};

const buildPlanBlock = (
  plan: EmergencyPlan,
  campuses: Campus[],
): string => {
  const campus = campusOf(campuses, plan.campusId);
  const steps = plan.steps
    .slice(0, 3)
    .map((step, index) => `${index + 1}. ${step}`)
    .join(' ');
  return [
    `【${plan.id}】${campus?.shortName ?? ''} ${plan.buildingName} · ${
      TYPE_LABELS[plan.type]
    } · ${plan.title}`,
    `疏散路线：${plan.route.join(' → ')}`,
    `集合点：${plan.assemblyPoints.join('、')}`,
    `广播词：${plan.broadcast}`,
    `处置步骤：${steps}`,
  ].join('\n');
};

export const buildKnowledgeSummary = (
  plans: EmergencyPlan[],
  campuses: Campus[],
): string => {
  const blocks: string[] = [];
  let total = 0;
  for (const plan of plans) {
    const block = buildPlanBlock(plan, campuses);
    if (total + block.length > CONTEXT_LIMIT) break;
    blocks.push(block);
    total += block.length + 1;
  }
  return clip(blocks.join('\n\n'));
};

export const buildPlanScope = (
  plans: EmergencyPlan[],
  event: SecurityEvent | null,
  limit = 2,
): EmergencyPlan[] => {
  if (!event) return plans.slice(0, limit);
  const anchors: EmergencyPlan[] = [
    ...plans.filter((plan) => plan.buildingId === event.buildingId),
    ...plans.filter(
      (plan) =>
        plan.campusId === event.campusId && plan.buildingId !== event.buildingId,
    ),
    ...plans,
  ];
  const seen = new Set<string>();
  const result: EmergencyPlan[] = [];
  for (const plan of anchors) {
    if (seen.has(plan.id)) continue;
    seen.add(plan.id);
    result.push(plan);
    if (result.length >= limit) break;
  }
  return result;
};

export const buildCitations = (
  event: SecurityEvent | null,
  scopePlans: EmergencyPlan[],
): Citation[] => {
  const citations: Citation[] = [];
  if (event) {
    citations.push({
      kind: 'event',
      id: event.id,
      label: `事件 ${event.id}`,
      to: `/alerts?focus=${event.id}`,
    });
  }
  scopePlans.forEach((plan) => {
    citations.push({
      kind: 'plan',
      id: plan.id,
      label: `预案 ${plan.id}`,
      to: '/prevention?tab=plans',
    });
  });
  return citations;
};

export const buildPrompt = (
  question: string,
  alertData: string,
  knowledgeSummary: string,
): string =>
  [
    '你是校园安防智能助手，面向一线保安、学校安全负责人和区域安全负责人作答。',
    '请基于下面的事件数据与预案知识库回答负责人问题：结论先行，先给判断再给依据，给出可直接执行的处置步骤，并注明引用的具体事件编号（EV-）与预案条目编号（PL-）。',
    '只使用提供的数据，不要编造不存在的事件、预案、人员或数字；数据不足时明确说明还缺哪些信息。',
    '输出使用简洁的中文分段与列表，不要输出与问题无关的客套话。',
    '【事件数据】',
    alertData,
    '【预案知识库】',
    knowledgeSummary,
    '【问题】',
    question,
  ].join('\n');
