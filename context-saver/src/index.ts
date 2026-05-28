// ============================================================
// ContextSaver-Hook — 公共 API 导出
// ============================================================

// Core types & constants
export type {
  TokenBudget,
  TokenSnapshot,
  AuditItem,
  AuditRequest,
  AuditResult,
  HandoverBaton,
  AgentType,
  HookInput,
  HookOutput,
  AgentAdapter,
  SubAgentProvider,
  ContextSaverConfig,
  EngineStatus,
  EngineState,
} from "./core/types.js";

export {
  getDefaultConfig,
  CONTEXT_WINDOW_SIZES,
  AUDIT_SYSTEM_PROMPT,
  BATON_TEMPLATE,
} from "./core/constants.js";

// Engine (lazy import for CLI usage)
// export { ContextSaverEngine } from "./core/engine.js";
