// ---- plugin:campus_security_ai_assistant_1 ----
// ============================================================
// 插件 campus_security_ai_assistant_1 (校园安防智能助手) 的类型定义
// 由 get_plugin_ai_json 自动生成
// ============================================================

export type CampusSecurityAiAssistantOneInput = {
  /** 预案知识库摘要内容（疏散预案、处置流程、分级标准等相关知识） */
  knowledge_summary?: string;
  /** 值班员提出的问题（如查询某栋楼疏散预案、解释告警等级、生成周报、事件复盘等） */
  user_question: string;
  /** 当前告警相关数据（告警类型、级别、时间、位置、详情等） */
  alert_data?: string;
};

/**
 * const input: CampusSecurityAiAssistantOneInput = { knowledge_summary, user_question, alert_data };
 * capabilityClient.load('campus_security_ai_assistant_1').callStream<CampusSecurityAiAssistantOneOutput>('textGenerate', input)
 * 每个 chunk 就是下面这个扁平对象，字段名与 CampusSecurityAiAssistantOneOutput 一致，外面没有 data / choices / message 包装：
 *   {"content":"示例文本","response":"示例文本"}
 * 返回值可能是 AsyncIterable<chunk>，也可能是 { output: AsyncIterable<chunk> }，取流前先归一化。
 * 逐段累加：
 *   for await (const chunk of stream) { result += chunk.content ?? ''; }
 */
export type CampusSecurityAiAssistantOneOutput = {
  content: string;
  response?: string;
};
// ---- end:campus_security_ai_assistant_1 ----