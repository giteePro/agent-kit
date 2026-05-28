// ============================================================
// Claude Code PreCompact Hook Handler
// ============================================================
// 在自动压缩触发前拦截，负责：
// 1. 阻断默认的黑盒压缩 (exit 2)
// 2. 启动 Sub-Agent 审计流程
// 3. 生成交接棒
// 4. 将交接棒注入为额外上下文
// ============================================================

import { claudeCodeAdapter } from "./hooks.js";
import { BudgetTracker } from "../../monitor/budget-tracker.js";
import type { HookInput } from "../../core/types.js";
import { loadConfig } from "../../core/config.js";
import { readFileSync } from "node:fs";

/**
 * 处理 PreCompact Hook
 *
 * Claude Code 在 Token 接近上限时会触发 auto-compact。
 * 我们拦截这一行为，用自己的审计流程替代。
 *
 * @param rawInput - Claude Code 通过 stdin 传入的 JSON
 */
export async function handlePreCompact(
  rawInput: string
): Promise<void> {
  const config = loadConfig();
  const input = claudeCodeAdapter.parseInput(rawInput);
  const sessionId = input.session_id;

  if (!sessionId) {
    process.exit(0); // 无法追踪，放行默认压缩
  }

  const trigger = (input as HookInput & { trigger?: string }).trigger;

  // 如果是用户手动触发的压缩，放行
  if (trigger === "manual") {
    process.exit(0);
  }

  // 自动压缩触发 — 阻断并启动我们的审计流程
  const tracker = new BudgetTracker(config, sessionId);

  // 二次确认：Token 确实达到阈值
  if (!tracker.isAuditNeeded()) {
    // 误报，放行默认压缩
    process.exit(0);
  }

  // === 阻断默认压缩 ===
  const pct = Math.round(tracker.getPercentage() * 100);
  process.stderr.write(
    `[ContextSaver] 🛑 Token usage at ${pct}% — blocking auto-compact, starting audit...\n`
  );

  // 读取完整 transcript 用于审计
  const transcriptPath = claudeCodeAdapter.getTranscriptPath(input);
  let conversationHistory = "";
  if (transcriptPath) {
    try {
      conversationHistory = readFileSync(transcriptPath, "utf-8");
    } catch {
      process.stderr.write(
        `[ContextSaver] ⚠️ Could not read transcript, allowing default compact\n`
      );
      process.exit(0);
    }
  }

  // 动态导入 engine（避免循环依赖）
  const { runAuditAndBuildBaton } = await import("../../core/engine.js");

  try {
    const baton = await runAuditAndBuildBaton(
      config,
      sessionId,
      conversationHistory,
      input.cwd
    );

    if (baton) {
      // 将交接棒注入为额外上下文
      // Claude Code 支持 hookSpecificOutput.additionalContext
      const output = {
        hookSpecificOutput: {
          additionalContext: baton.handoverPrompt,
        },
        reason: `[ContextSaver] Context preserved (${baton.tokenCount} tokens). Starting new session with handover baton.`,
      };

      // 写入交接棒文件备份
      process.stdout.write(JSON.stringify(output) + "\n");
      process.exit(0);
    } else {
      // 审计失败，放行默认压缩
      process.stderr.write(
        `[ContextSaver] ⚠️ Audit failed, allowing default compact\n`
      );
      process.exit(0);
    }
  } catch (error) {
    process.stderr.write(
      `[ContextSaver] ❌ Error during audit: ${error}. Allowing default compact.\n`
    );
    process.exit(0);
  }
}
