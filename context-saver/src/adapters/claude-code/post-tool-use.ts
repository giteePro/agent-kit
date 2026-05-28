// ============================================================
// Claude Code PostToolUse Hook Handler
// ============================================================
// 在每个工具调用后触发，负责：
// 1. 从 Agent 工具输出中采集 Token 数据 (Tier 1)
// 2. 从 Transcript 文件增量计数 Token (Tier 2)
// 3. 更新 Budget Tracker
// 4. 判断是否需要触发审计
// ============================================================

import { claudeCodeAdapter } from "./hooks.js";
import { TranscriptReader } from "../../monitor/transcript-reader.js";
import { BudgetTracker } from "../../monitor/budget-tracker.js";
import type { TokenSnapshot } from "../../core/types.js";
import { loadConfig } from "../../core/config.js";

const transcriptReader = new TranscriptReader();

/**
 * 处理 PostToolUse Hook
 *
 * @param rawInput - Claude Code 通过 stdin 传入的 JSON
 * @returns 处理结果 (exit 0 = allow)
 */
export async function handlePostToolUse(
  rawInput: string
): Promise<void> {
  const config = loadConfig();
  const input = claudeCodeAdapter.parseInput(rawInput);
  const sessionId = input.session_id;

  if (!sessionId) {
    // 没有 session_id，无法追踪
    process.exit(0);
  }

  const tracker = new BudgetTracker(config, sessionId);

  // Tier 1: 尝试从 Hook 数据中获取 Token
  const hookTokenData = claudeCodeAdapter.getTokenData(input);
  if (hookTokenData) {
    const budget = tracker.getTokenBudget();
    hookTokenData.budget = budget.maxTokens;
    hookTokenData.percentage = hookTokenData.totalTokens / budget.maxTokens;
    tracker.update(hookTokenData);
  }

  // Tier 2: 从 Transcript 文件读取并计数
  const transcriptPath = claudeCodeAdapter.getTranscriptPath(input);
  if (transcriptPath) {
    const count = transcriptReader.getCount(transcriptPath);
    if (count.totalTokens > 0) {
      const budget = tracker.getTokenBudget();
      const snapshot: TokenSnapshot = {
        timestamp: new Date().toISOString(),
        totalTokens: count.totalTokens,
        budget: budget.maxTokens,
        percentage: count.totalTokens / budget.maxTokens,
        source: "transcript_count",
        sessionId,
      };
      tracker.update(snapshot);
    }
  }

  // 检查是否需要审计
  if (tracker.isWarning() && !tracker.isAuditNeeded()) {
    // 警告级别 — 输出提示但不阻断
    const pct = Math.round(tracker.getPercentage() * 100);
    process.stderr.write(
      `[ContextSaver] ⚠️ Token usage at ${pct}% — approaching limit\n`
    );
  }

  // 正常放行
  process.exit(0);
}
