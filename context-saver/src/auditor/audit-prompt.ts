// ============================================================
// Audit Prompt — 结构化审计 Prompt 模板
// ============================================================

import { AUDIT_SYSTEM_PROMPT } from "../core/constants.js";
import type { AuditRequest } from "../core/types.js";

/**
 * 构建审计请求的 User Prompt
 */
export function buildAuditUserPrompt(request: AuditRequest): string {
  return `## Conversation to Audit

${truncateToTokenLimit(request.conversationHistory, 100_000)}

${request.projectContext ? `## Project Context\n${request.projectContext}\n` : ""}

Analyze the conversation above and extract the structured JSON summary.`;
}

/**
 * 获取审计用的 System Prompt
 */
export function getAuditSystemPrompt(): string {
  return AUDIT_SYSTEM_PROMPT;
}

/**
 * 简单截断文本到大约 targetTokens 个 Token
 * 使用字符估算 (3 chars/token) 做粗略截断
 */
function truncateToTokenLimit(text: string, targetTokens: number): string {
  const approxChars = targetTokens * 3;
  if (text.length <= approxChars) return text;

  // 保留开头和结尾，中间截断
  const headSize = Math.floor(approxChars * 0.7);
  const tailSize = Math.floor(approxChars * 0.3);
  const head = text.slice(0, headSize);
  const tail = text.slice(text.length - tailSize);
  return `${head}\n\n... [truncated ${Math.round((text.length - headSize - tailSize) / 3)} tokens omitted] ...\n\n${tail}`;
}
