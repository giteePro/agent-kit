// ============================================================
// Checklist — 从审计结果生成用户选择列表
// ============================================================

import type { AuditItem, AuditResult } from "../core/types.js";

export interface ChecklistGroup {
  category: AuditItem["category"];
  label: string;
  items: ChecklistEntry[];
}

export interface ChecklistEntry {
  id: string;
  title: string;
  detail: string;
  relevance: AuditItem["relevance"];
  tokens: number;
  checked: boolean;
}

const CATEGORY_LABELS: Record<AuditItem["category"], string> = {
  decision: "核心决策",
  asset: "可用资产",
  progress: "当前进度",
  task: "待办任务",
};

/**
 * 将审计结果转化为 Checklist 分组
 */
export function auditToChecklist(
  auditResult: AuditResult,
  autoSelectCritical: boolean
): ChecklistGroup[] {
  const groups: ChecklistGroup[] = [];

  const categories: Array<{
    key: AuditItem["category"];
    items: AuditItem[];
  }> = [
    { key: "decision", items: auditResult.coreDecisions },
    { key: "asset", items: auditResult.usefulAssets },
    { key: "progress", items: auditResult.currentProgress },
    { key: "task", items: auditResult.openTasks },
  ];

  for (const { key, items } of categories) {
    if (items.length === 0) continue;

    groups.push({
      category: key,
      label: CATEGORY_LABELS[key],
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.detail,
        relevance: item.relevance,
        tokens: item.tokens,
        checked: autoSelectCritical
          ? item.relevance === "critical" || item.defaultChecked
          : item.defaultChecked,
      })),
    });
  }

  return groups;
}

/**
 * 计算 Checklist 的总 Token 数
 */
export function calculateTotalTokens(
  groups: ChecklistGroup[],
  selectedIds: string[]
): number {
  let total = 0;
  for (const group of groups) {
    for (const item of group.items) {
      if (selectedIds.includes(item.id)) {
        total += item.tokens;
      }
    }
  }
  return total;
}

/**
 * 从 Checklist 中获取所有选中的 ID
 */
export function getDefaultSelectedIds(groups: ChecklistGroup[]): string[] {
  const ids: string[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.checked) {
        ids.push(item.id);
      }
    }
  }
  return ids;
}
