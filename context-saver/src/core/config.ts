// ============================================================
// Config — 配置加载 & 合并
// ============================================================

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { ContextSaverConfig, SubAgentProvider } from "./types.js";
import {
  getDefaultConfig,
  CONFIG_FILENAME,
  ENV_CONFIG_PATH,
  ENV_API_KEY,
  ENV_PROVIDER,
  ENV_MODEL,
  ENV_ENDPOINT,
} from "./constants.js";

/**
 * 加载配置（优先级从高到低）
 *
 * 1. 代码传入的 overrides
 * 2. CONTEXT_SAVER_* 环境变量
 * 3. context-saver.config.json 配置文件
 * 4. 内置默认值
 *
 * 默认不配置 API Key —— 直接复用 Agent 自带的模型做审计。
 * 仅在设置 CONTEXT_SAVER_API_KEY 时才走外部 API。
 */
export function loadConfig(
  overrides?: Partial<ContextSaverConfig>
): ContextSaverConfig {
  const defaults = getDefaultConfig(overrides?.agent);
  const fileConfig = loadConfigFromFiles();
  const envConfig = loadConfigFromEnv();

  const merged: ContextSaverConfig = {
    ...defaults,
    ...fileConfig,
    ...envConfig,
    ...overrides,
  };

  return merged;
}

/**
 * 保存配置到文件
 */
export function saveConfig(
  config: ContextSaverConfig,
  targetDir: string
): void {
  const path = join(targetDir, CONFIG_FILENAME);
  writeFileSync(path, JSON.stringify(config, null, 2), "utf-8");
}

/**
 * 判断是否使用外部 API（而非 Agent 自带模型）
 */
export function useExternalApi(config: ContextSaverConfig): boolean {
  return !!config.subAgentApiKey;
}

// --- 内部 ---

function loadConfigFromFiles(): Partial<ContextSaverConfig> {
  const candidates = [
    process.env[ENV_CONFIG_PATH],
    CONFIG_FILENAME,
    findProjectRootConfig(),
    join(process.env.HOME || "~", ".context-saver", "config.json"),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    const resolved = candidate.startsWith("~")
      ? candidate.replace("~", process.env.HOME || "~")
      : candidate;

    if (existsSync(resolved)) {
      try {
        return JSON.parse(readFileSync(resolved, "utf-8"));
      } catch {
        // 忽略解析错误
      }
    }
  }

  return {};
}

function loadConfigFromEnv(): Partial<ContextSaverConfig> {
  const env: Partial<ContextSaverConfig> = {};

  if (process.env[ENV_API_KEY]) {
    env.subAgentApiKey = process.env[ENV_API_KEY];
  }
  if (process.env[ENV_PROVIDER]) {
    env.subAgentProvider = process.env[ENV_PROVIDER] as SubAgentProvider;
  }
  if (process.env[ENV_MODEL]) {
    env.subAgentModel = process.env[ENV_MODEL];
  }
  if (process.env[ENV_ENDPOINT]) {
    env.subAgentEndpoint = process.env[ENV_ENDPOINT];
  }
  if (process.env.CONTEXT_SAVER_MAX_TOKENS) {
    env.maxContextTokens = parseInt(process.env.CONTEXT_SAVER_MAX_TOKENS, 10);
  }
  if (process.env.CONTEXT_SAVER_THRESHOLD) {
    env.auditThreshold = parseFloat(process.env.CONTEXT_SAVER_THRESHOLD);
  }
  if (process.env.CONTEXT_SAVER_BATON_MAX_TOKENS) {
    env.batonMaxTokens = parseInt(process.env.CONTEXT_SAVER_BATON_MAX_TOKENS, 10);
  }

  return env;
}

function findProjectRootConfig(): string | null {
  let dir = process.cwd();
  for (let i = 0; i < 20; i++) {
    const candidate = join(dir, CONFIG_FILENAME);
    if (existsSync(candidate)) return candidate;

    const rootMarkers = [".git", "package.json", ".claude"];
    if (rootMarkers.some((m) => existsSync(join(dir, m)))) {
      return candidate;
    }

    const parent = join(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}
