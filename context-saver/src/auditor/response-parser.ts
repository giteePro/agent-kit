// ============================================================
// Response Parser — Sub-Agent JSON 响应校验 & 规范化
// ============================================================

import type { AuditItem, AuditResult, Relevance } from "../core/types.js";
import { countTokens } from "../monitor/token-counter.js";
import { randomUUID } from "node:crypto";

/**
 * 解析 Sub-Agent 返回的 JSON 字符串为 AuditResult
 *
 * 处理策略：
 * 1. 尝试直接 JSON.parse
 * 2. 如果失败，尝试提取 ```json ... ``` 代码块
 * 3. 如果仍失败，降级到启发式提取
 */
export function parseAuditResponse(raw: string): AuditResult {
  // Step 1: 清理可能的 markdown 代码块包装
  let cleaned = raw.trim();
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.slice(7);
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();

  // Step 2: 尝试 JSON 解析
  try {
    const parsed = JSON.parse(cleaned);
    return normalizeAuditResult(parsed);
  } catch {
    // JSON 解析失败，尝试提取 JSON 部分
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        return normalizeAuditResult(parsed);
      } catch {
        // 放弃
      }
    }
  }

  // Step 3: 降级到启发式提取
  return heuristicFallback(raw);
}

// --- 规范化 ---

interface RawAuditItem {
  title?: string;
  detail?: string;
  relevance?: string;
  [key: string]: unknown;
}

interface RawAuditResult {
  coreDecisions?: RawAuditItem[];
  usefulAssets?: RawAuditItem[];
  currentProgress?: RawAuditItem[];
  openTasks?: RawAuditItem[];
  summary?: string;
  [key: string]: unknown;
}

function normalizeAuditResult(raw: RawAuditResult): AuditResult {
  return {
    coreDecisions: normalizeItems(raw.coreDecisions || [], "decision"),
    usefulAssets: normalizeItems(raw.usefulAssets || [], "asset"),
    currentProgress: normalizeItems(raw.currentProgress || [], "progress"),
    openTasks: normalizeItems(raw.openTasks || [], "task"),
    summary: typeof raw.summary === "string" ? raw.summary : "",
  };
}

function normalizeItems(
  items: RawAuditItem[],
  category: AuditItem["category"]
): AuditItem[] {
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item && (item.title || item.detail))
    .map((item) => {
      const title = String(item.title || "Untitled");
      const detail = String(item.detail || item.title || "");
      const relevance = normalizeRelevance(item.relevance);
      const text = `${title}\n${detail}`;
      return {
        id: randomUUID().slice(0, 8),
        category,
        title,
        detail,
        relevance,
        tokens: countTokens(text),
        defaultChecked: relevance === "critical",
      };
    });
}

function normalizeRelevance(value: unknown): Relevance {
  if (typeof value !== "string") return "supplementary";
  const lower = value.toLowerCase().trim();
  if (lower === "critical" || lower === "important" || lower === "supplementary") {
    return lower;
  }
  return "supplementary";
}

// --- 启发式降级 ---

function heuristicFallback(raw: string): AuditResult {
  // 将原始文本按段落拆分成多个 "progress" 项
  const paragraphs = raw
    .split(/\n\n+/)
    .filter((p) => p.trim().length > 20)
    .slice(0, 10);

  const items: AuditItem[] = paragraphs.map((text, i) => ({
    id: `heuristic-${i}`,
    category: "progress" as const,
    title: text.slice(0, 80).trim(),
    detail: text.trim(),
    relevance: (i < 3 ? "important" : "supplementary") as Relevance,
    tokens: countTokens(text),
    defaultChecked: i < 3,
  }));

  return {
    coreDecisions: [],
    usefulAssets: [],
    currentProgress: items,
    openTasks: [],
    summary: "⚠️ Sub-Agent returned non-JSON response. Extracted raw text as fallback.",
  };
}
