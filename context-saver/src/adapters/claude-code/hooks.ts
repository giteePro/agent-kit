// ============================================================
// Claude Code Adapter — 通用 Hook 注册辅助
// ============================================================

import type {
  AgentAdapter,
  HookInput,
  HookOutput,
  TokenSnapshot,
  ContextSaverConfig,
} from "../../core/types.js";

/**
 * Claude Code Hook 通用解析 & 输出逻辑
 * 所有 Claude Code Hook 处理器共享此模块
 */
export const claudeCodeAdapter: AgentAdapter = {
  name: "claude-code",

  parseInput(raw: string | Record<string, unknown>): HookInput {
    const data = typeof raw === "string" ? JSON.parse(raw) : raw;
    return {
      session_id: String(data.session_id ?? ""),
      transcript_path: String(data.transcript_path ?? ""),
      cwd: String(data.cwd ?? ""),
      hook_event_name: String(data.hook_event_name ?? ""),
      ...data,
    };
  },

  formatOutput(result: HookOutput): string {
    // Claude Code 期望 JSON stdout + exit code
    if (result.decision === "deny") {
      // exit code 2 = block the action
      // 输出 JSON 到 stderr (Claude Code 从 stderr 读取 reason)
      if (result.reason) {
        process.stderr.write(result.reason + "\n");
      }
      process.exit(2);
    }

    // exit code 0 = allow / passthrough
    const output: Record<string, unknown> = {};
    if (result.hookSpecificOutput) {
      Object.assign(output, result.hookSpecificOutput);
    }
    if (result.reason) {
      output.reason = result.reason;
    }
    return JSON.stringify(output);
  },

  getTranscriptPath(input: HookInput): string {
    return input.transcript_path;
  },

  getTokenData(input: HookInput): TokenSnapshot | null {
    // Claude Code PostToolUse 中 Agent 工具的输出包含 totalTokens
    const toolOutput = input.tool_output as Record<string, unknown> | undefined;
    if (toolOutput && typeof toolOutput.totalTokens === "number") {
      return {
        timestamp: new Date().toISOString(),
        totalTokens: toolOutput.totalTokens as number,
        budget: 0, // 由 engine 填充
        percentage: 0,
        source: "hook_data",
        sessionId: input.session_id,
      };
    }
    return null;
  },

  installHooks(_projectRoot: string, _config: ContextSaverConfig): void {
    throw new Error("Use installClaudeCodeHooks() from settings-template.ts");
  },
};
