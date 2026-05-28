// ============================================================
// ContextSaver-Hook — 默认常量 & Prompt 模板
// ============================================================

import { AgentType, ContextSaverConfig, SubAgentProvider } from "./types.js";

// --- 默认配置 ---

export const DEFAULT_MAX_CONTEXT_TOKENS = 200_000;
export const DEFAULT_WARNING_THRESHOLD = 0.80;
export const DEFAULT_AUDIT_THRESHOLD = 0.90;
export const DEFAULT_BATON_MAX_TOKENS = 8_000;

export const DEFAULT_SUB_AGENT_MODEL: Record<SubAgentProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-20241022",
  ollama: "llama3.2",
  custom: "gpt-4o-mini",
};

export const DEFAULT_STORAGE_DIR = ".context-saver";

export const CONTEXT_WINDOW_SIZES: Record<AgentType, number> = {
  "claude-code": 200_000,
  codex: 128_000,
  opencode: 200_000,
};

// --- 环境变量名（专用命名空间，不挤占其他工具的变量） ---

export const ENV_API_KEY = "CONTEXT_SAVER_API_KEY";
export const ENV_PROVIDER = "CONTEXT_SAVER_PROVIDER";
export const ENV_MODEL = "CONTEXT_SAVER_MODEL";
export const ENV_ENDPOINT = "CONTEXT_SAVER_ENDPOINT";
export const ENV_CONFIG_PATH = "CONTEXT_SAVER_CONFIG";

// --- 文件名 ---

export const CONFIG_FILENAME = "context-saver.config.json";
export const STATE_FILENAME = (sessionId: string) =>
  `state-${sessionId}.json`;
export const AUDIT_FILENAME = (sessionId: string) =>
  `audit-${sessionId}.json`;
export const BATON_FILENAME = (sessionId: string) =>
  `baton-${sessionId}.md`;
export const SELECTIONS_FILENAME = (sessionId: string) =>
  `selections-${sessionId}.json`;

// --- Sub-Agent 审计 Prompt ---

export const AUDIT_SYSTEM_PROMPT = `You are a conversation auditor specializing in software development sessions. Analyze the conversation below and extract a structured summary of the most important context.

Return ONLY valid JSON matching this exact schema:
{
  "coreDecisions": [{ "title": "...", "detail": "...", "relevance": "critical|important|supplementary" }],
  "usefulAssets": [{ "title": "...", "detail": "...", "relevance": "critical|important|supplementary" }],
  "currentProgress": [{ "title": "...", "detail": "...", "relevance": "critical|important|supplementary" }],
  "openTasks": [{ "title": "...", "detail": "...", "relevance": "critical|important|supplementary" }],
  "summary": "2-3 sentence executive summary of the session"
}

Rules:
- Each item's "detail" must be SELF-CONTAINED — usable without the surrounding conversation
- Mark as "critical" anything needed to continue the current task without regression
- Mark as "important" things that significantly improve productivity but aren't strictly required
- Mark as "supplementary" nice-to-have context
- Keep total output under 2000 tokens
- Prefer specific code references (file paths, function names, line numbers) over vague descriptions
- For "coreDecisions", capture architectural choices, library selections, pattern agreements
- For "usefulAssets", capture working code snippets, config files, API schemas discovered
- For "currentProgress", capture what was just completed and what was in-flight
- For "openTasks", capture remaining work items and known blockers`;

// --- 交接棒模板 ---

export const BATON_TEMPLATE = `## 会话交接上下文

以下是从上一会话（Token 预算耗尽）中保留的核心上下文。

### 核心决策
{decisions}

### 可用资产
{assets}

### 当前进度
{progress}

### 待办任务
{tasks}

### 摘要
{summary}

---
> 由 ContextSaver-Hook 自动生成 | 原会话 ID: {sessionId} | 生成时间: {timestamp}
> 请从上一会话停下的地方继续。
`;

// --- 默认配置工厂 ---

/**
 * 每个 Agent 对应的默认审计模型（使用 Agent 自带的快速模型）
 */
const AGENT_DEFAULT_PROVIDER: Record<AgentType, SubAgentProvider> = {
  "claude-code": "anthropic",
  codex: "openai",
  opencode: "anthropic",
};

export function getDefaultConfig(
  agent: AgentType = "claude-code"
): ContextSaverConfig {
  const provider = AGENT_DEFAULT_PROVIDER[agent];
  return {
    maxContextTokens: CONTEXT_WINDOW_SIZES[agent],
    warningThreshold: DEFAULT_WARNING_THRESHOLD,
    auditThreshold: DEFAULT_AUDIT_THRESHOLD,
    subAgentProvider: provider,
    subAgentModel: DEFAULT_SUB_AGENT_MODEL[provider],
    batonMaxTokens: DEFAULT_BATON_MAX_TOKENS,
    autoSelectCritical: true,
    storageDir: DEFAULT_STORAGE_DIR,
    agent,
  };
}
