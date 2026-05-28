// ============================================================
// Token Counter — gpt-tokenizer 封装，纯前端 Token 计算
// ============================================================

import { encode } from "gpt-tokenizer";

/**
 * 计算文本的 Token 数量
 * 使用 gpt-tokenizer (GPT-4 compatible cl100k_base 编码)
 * 注意：与 Claude 实际 Token 计数有 ~10% 偏差，我们通过
 * auditThreshold (0.90) 预留了安全余量
 */
export function countTokens(text: string): number {
  if (!text || text.length === 0) return 0;
  try {
    return encode(text).length;
  } catch {
    // gpt-tokenizer 对某些 Unicode 可能失败，回退到估算
    return estimateTokens(text);
  }
}

/**
 * 批量计算多条消息的 Token 总数
 */
export function countMessagesTokens(
  messages: Array<{ role: string; content: string }>
): number {
  let total = 0;
  for (const msg of messages) {
    // 每条消息有 ~4 tokens 的开销 (role, separators)
    total += 4;
    total += countTokens(msg.content);
    total += countTokens(msg.role);
  }
  // 对话级开销
  total += 2;
  return total;
}

/**
 * Tier 3 兜底估算：基于字符数
 * 英文/代码约 3.5 chars/token，中文约 2 chars/token
 * 混合场景取 3.0 chars/token
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 3.0);
}

/**
 * 计算文本是否在给定的 Token 预算内
 */
export function isWithinBudget(text: string, budget: number): boolean {
  return countTokens(text) <= budget;
}
