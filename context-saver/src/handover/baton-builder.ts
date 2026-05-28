// ============================================================
// Baton Builder — 从审计结果组装交接棒 Prompt
// ============================================================

import type { AuditItem, AuditResult, HandoverBaton } from "../core/types.js";
import { countTokens } from "../monitor/token-counter.js";
import { BATON_TEMPLATE } from "../core/constants.js";

/**
 * 从用户选择的审计项生成交接棒
 */
export function buildBaton(
  auditResult: AuditResult,
  selectedIds: string[],
  sessionId: string,
  agent: HandoverBaton["agent"],
  maxTokens: number
): HandoverBaton {
  const allItems = [
    ...auditResult.coreDecisions,
    ...auditResult.usefulAssets,
    ...auditResult.currentProgress,
    ...auditResult.openTasks,
  ];

  // 筛选用户选择的项
  let selectedItems = allItems.filter((item) =>
    selectedIds.includes(item.id)
  );

  // 按 category 分组并组装 Prompt
  let handoverPrompt = assemblePrompt(selectedItems, auditResult.summary, sessionId);

  // 如果超过 Token 预算，逐步裁剪 supplementary → important
  let tokenCount = countTokens(handoverPrompt);
  while (tokenCount > maxTokens && selectedItems.length > 0) {
    const removable = selectedItems
      .filter((i) => i.relevance !== "critical")
      .sort((a, b) => {
        const order = { supplementary: 0, important: 1, critical: 2 };
        return order[a.relevance] - order[b.relevance];
      });

    if (removable.length === 0) break;
    selectedItems = selectedItems.filter((i) => i.id !== removable[0].id);
    handoverPrompt = assemblePrompt(selectedItems, auditResult.summary, sessionId);
    tokenCount = countTokens(handoverPrompt);
  }

  return {
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    sessionId,
    agent,
    selectedItems,
    handoverPrompt,
    tokenCount,
  };
}

/**
 * MVP 快捷方法：自动选择所有 critical 和 important 项
 */
export function buildBatonAutoSelect(
  auditResult: AuditResult,
  sessionId: string,
  agent: HandoverBaton["agent"],
  maxTokens: number
): HandoverBaton {
  const allItems = [
    ...auditResult.coreDecisions,
    ...auditResult.usefulAssets,
    ...auditResult.currentProgress,
    ...auditResult.openTasks,
  ];

  const selectedIds = allItems
    .filter((item) => item.relevance === "critical" || item.relevance === "important")
    .map((item) => item.id);

  return buildBaton(auditResult, selectedIds, sessionId, agent, maxTokens);
}

// --- 内部辅助 ---

function assemblePrompt(
  items: AuditItem[],
  summary: string,
  sessionId: string
): string {
  const decisions = items.filter((i) => i.category === "decision");
  const assets = items.filter((i) => i.category === "asset");
  const progress = items.filter((i) => i.category === "progress");
  const tasks = items.filter((i) => i.category === "task");

  return BATON_TEMPLATE
    .replace("{decisions}", formatItems(decisions) || "_No decisions preserved_")
    .replace("{assets}", formatItems(assets) || "_No assets preserved_")
    .replace("{progress}", formatItems(progress) || "_No progress preserved_")
    .replace("{tasks}", formatItems(tasks) || "_No tasks preserved_")
    .replace("{summary}", summary || "_No summary available_")
    .replace("{sessionId}", sessionId)
    .replace("{timestamp}", new Date().toISOString());
}

function formatItems(items: AuditItem[]): string {
  if (items.length === 0) return "";
  return items
    .map((item) => `- **${item.title}**: ${item.detail}`)
    .join("\n");
}
