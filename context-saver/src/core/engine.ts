// ============================================================
// Engine — 主编排器：监控 → 审计 → 交接
// ============================================================

import type {
  ContextSaverConfig,
  HandoverBaton,
} from "./types.js";
import { callSubAgent } from "../auditor/sub-agent-client.js";
import { buildBatonAutoSelect } from "../handover/baton-builder.js";
import { Storage } from "../handover/storage.js";
import {
  auditToChecklist,
  getDefaultSelectedIds,
} from "../handover/checklist.js";

/**
 * 核心引擎函数：执行审计并生成交接棒
 *
 * 由 PreCompact Hook 调用，负责整个审计 → 交接流程。
 * MVP 阶段自动选择 critical + important 项，跳过 Checklist UI。
 */
export async function runAuditAndBuildBaton(
  config: ContextSaverConfig,
  sessionId: string,
  conversationHistory: string,
  projectRoot: string
): Promise<HandoverBaton | null> {
  const storage = new Storage(config);
  storage.ensureDir();

  try {
    // Step 1: 调用 Sub-Agent 审计
    const auditRequest = {
      conversationHistory,
      projectContext: projectRoot,
      sessionId,
      maxOutputTokens: 4000,
    };

    const auditResult = await callSubAgent(auditRequest, config);

    // 保存审计结果
    storage.saveAuditResult(sessionId, auditResult);

    // Step 2: 生成 Checklist（MVP 阶段自动选择）
    const checklist = auditToChecklist(
      auditResult,
      config.autoSelectCritical
    );
    const selectedIds = getDefaultSelectedIds(checklist);

    // 保存选择
    storage.saveSelections(sessionId, selectedIds);

    // Step 3: 组装交接棒
    const baton = buildBatonAutoSelect(
      auditResult,
      sessionId,
      config.agent,
      config.batonMaxTokens
    );

    // 保存交接棒
    storage.saveBaton(sessionId, baton);

    return baton;
  } catch (error) {
    // Sub-Agent 调用失败，尝试降级
    process.stderr.write(
      `[ContextSaver] Sub-Agent call failed: ${error}. Attempting fallback.\n`
    );

    return fallbackBaton(conversationHistory, sessionId, config);
  }
}

/**
 * 降级方案：不调用 Sub-Agent，直接提取最后几条消息作为交接棒
 */
function fallbackBaton(
  conversationHistory: string,
  sessionId: string,
  config: ContextSaverConfig
): HandoverBaton | null {
  try {
    // 将 JSONL 转为文本段落
    const lines = conversationHistory
      .split("\n")
      .filter((l) => l.trim())
      .slice(-20); // 最后 20 行

    const recentContext = lines
      .map((line) => {
        try {
          const parsed = JSON.parse(line);
          return extractTextFromParsed(parsed);
        } catch {
          return line.slice(0, 200);
        }
      })
      .filter(Boolean)
      .join("\n\n");

    if (!recentContext) return null;

    const prompt = `## 会话交接上下文 (Fallback)\n\n以下是从上一会话末尾提取的最近对话片段：\n\n${recentContext}\n\n---\n> 由 ContextSaver-Hook Fallback 生成 | 会话 ID: ${sessionId}`;

    return {
      version: "0.1.0",
      generatedAt: new Date().toISOString(),
      sessionId,
      agent: config.agent,
      selectedItems: [],
      handoverPrompt: prompt,
      tokenCount: prompt.length,
    };
  } catch {
    return null;
  }
}

/**
 * 为新会话加载最近的交接棒
 */
export function loadBatonForNewSession(
  config: ContextSaverConfig
): HandoverBaton | null {
  const storage = new Storage(config);
  const baton = storage.findLatestBaton();
  return baton;
}

// --- 内部辅助 ---

function extractTextFromParsed(parsed: Record<string, unknown>): string | null {
  if (typeof parsed.content === "string") return parsed.content.slice(0, 500);
  if (parsed.message && typeof (parsed.message as { content?: string }).content === "string") {
    return ((parsed.message as { content: string }).content).slice(0, 500);
  }
  return null;
}
