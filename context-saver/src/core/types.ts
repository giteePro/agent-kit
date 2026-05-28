// ============================================================
// ContextSaver-Hook — 共享类型定义
// ============================================================

// --- Token 监控 ---

export interface TokenBudget {
  /** 模型上下文窗口大小 (e.g. 200000 for Claude) */
  maxTokens: number;
  /** 警告水位 (default 0.80) */
  warningThreshold: number;
  /** 审计触发水位 (default 0.90) */
  auditThreshold: number;
  /** 当前已用 Token */
  currentUsage: number;
}

export interface TokenSnapshot {
  timestamp: string;
  totalTokens: number;
  budget: number;
  percentage: number;
  /** Token 数据来源 */
  source: "hook_data" | "transcript_count" | "estimate";
  sessionId: string;
}

// --- Sub-Agent 审计 ---

export type Relevance = "critical" | "important" | "supplementary";

export interface AuditItem {
  id: string;
  category: "decision" | "asset" | "progress" | "task";
  title: string;
  detail: string;
  relevance: Relevance;
  /** 包含此项的约估 Token 数 */
  tokens: number;
  /** Sub-Agent 是否建议默认勾选 */
  defaultChecked: boolean;
}

export interface AuditRequest {
  conversationHistory: string;
  projectContext: string;
  sessionId: string;
  /** 审计结果的最大 Token 数 */
  maxOutputTokens: number;
}

export interface AuditResult {
  coreDecisions: AuditItem[];
  usefulAssets: AuditItem[];
  currentProgress: AuditItem[];
  openTasks: AuditItem[];
  summary: string;
}

// --- 交接棒 ---

export type AgentType = "claude-code" | "codex" | "opencode";

export interface HandoverBaton {
  version: string;
  generatedAt: string;
  sessionId: string;
  agent: AgentType;
  selectedItems: AuditItem[];
  handoverPrompt: string;
  tokenCount: number;
}

// --- Agent Adapter 接口 ---

export interface HookInput {
  session_id: string;
  transcript_path: string;
  cwd: string;
  hook_event_name: string;
  [key: string]: unknown;
}

export interface HookOutput {
  decision?: "allow" | "deny";
  reason?: string;
  /** Agent 特定输出 (如 Claude Code 的 additionalContext) */
  hookSpecificOutput?: Record<string, unknown>;
}

export interface AgentAdapter {
  name: AgentType;
  /** 解析 Hook stdin JSON 输入 */
  parseInput(raw: string | Record<string, unknown>): HookInput;
  /** 格式化 Hook stdout 输出 */
  formatOutput(result: HookOutput): string;
  /** 获取 Transcript 文件路径 */
  getTranscriptPath(input: HookInput): string;
  /** 尝试从 Hook 数据中获取 Token 快照 (可能返回 null) */
  getTokenData(input: HookInput): TokenSnapshot | null;
  /** 将 Hook 配置安装到目标项目 */
  installHooks(projectRoot: string, config: ContextSaverConfig): void;
}

// --- 配置 ---

export type SubAgentProvider = "openai" | "anthropic" | "ollama" | "custom";

export interface ContextSaverConfig {
  /** 模型上下文窗口 Token 上限 */
  maxContextTokens: number;
  /** 警告水位百分比 */
  warningThreshold: number;
  /** 审计触发水位百分比 */
  auditThreshold: number;
  /** Sub-Agent 提供商 */
  subAgentProvider: SubAgentProvider;
  /** Sub-Agent 模型名 */
  subAgentModel: string;
  /** Sub-Agent API Key (优先从环境变量读取) */
  subAgentApiKey?: string;
  /** 自定义 API 端点 (Ollama / 第三方代理) */
  subAgentEndpoint?: string;
  /** 交接棒最大 Token 数 */
  batonMaxTokens: number;
  /** 是否自动选择 critical 项 (MVP: true) */
  autoSelectCritical: boolean;
  /** 状态持久化目录 */
  storageDir: string;
  /** 目标 Agent 类型 */
  agent: AgentType;
}

// --- 引擎状态 ---

export type EngineStatus =
  | "idle"
  | "monitoring"
  | "warning"
  | "auditing"
  | "awaiting_selection"
  | "handover_ready"
  | "error";

export interface EngineState {
  status: EngineStatus;
  sessionId: string;
  agent: AgentType;
  budget: TokenBudget;
  lastAudit?: AuditResult;
  lastBaton?: HandoverBaton;
  error?: string;
  updatedAt: string;
}
