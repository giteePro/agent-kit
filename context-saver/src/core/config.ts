// ============================================================
// Config — 配置加载 & 合并
// ============================================================

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { ContextSaverConfig, SubAgentProvider } from "./types.js";
import {
  getDefaultConfig,
  CONFIG_FILENAME,
  ENV_CONFIG_PATH,
  ENV_API_KEY,
  ENV_OPENAI_KEY,
  ENV_ANTHROPIC_KEY,
} from "./constants.js";

/**
 * 加载配置（优先级从高到低）
 *
 * 1. 环境变量 CONTEXT_SAVER_CONFIG 指定的文件
 * 2. 当前目录的 context-saver.config.json
 * 3. 项目根目录的 context-saver.config.json
 * 4. 全局 ~/.context-saver/config.json
 * 5. 内置默认值
 */
export function loadConfig(
  overrides?: Partial<ContextSaverConfig>
): ContextSaverConfig {
  const defaults = getDefaultConfig(overrides?.agent);

  // 从文件加载
  const fileConfig = loadConfigFromFiles();

  // 从环境变量加载
  const envConfig = loadConfigFromEnv();

  // 合并（优先级：overrides > env > file > defaults）
  const merged: ContextSaverConfig = {
    ...defaults,
    ...fileConfig,
    ...envConfig,
    ...overrides,
  };

  // API Key 特殊处理
  if (!merged.subAgentApiKey) {
    merged.subAgentApiKey =
      process.env[ENV_API_KEY] ||
      (merged.subAgentProvider === "openai" ? process.env[ENV_OPENAI_KEY] : undefined) ||
      (merged.subAgentProvider === "anthropic" ? process.env[ENV_ANTHROPIC_KEY] : undefined);
  }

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

// --- 内部 ---

function loadConfigFromFiles(): Partial<ContextSaverConfig> {
  // 按优先级尝试加载
  const candidates = [
    process.env[ENV_CONFIG_PATH], // 环境变量指定路径
    CONFIG_FILENAME,              // 当前目录
    findProjectRootConfig(),      // 项目根目录
    join(process.env.HOME || "~", ".context-saver", "config.json"), // 全局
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

  if (process.env.CONTEXT_SAVER_MAX_TOKENS) {
    env.maxContextTokens = parseInt(process.env.CONTEXT_SAVER_MAX_TOKENS, 10);
  }
  if (process.env.CONTEXT_SAVER_THRESHOLD) {
    env.auditThreshold = parseFloat(process.env.CONTEXT_SAVER_THRESHOLD);
  }
  if (process.env.CONTEXT_SAVER_PROVIDER) {
    env.subAgentProvider = process.env.CONTEXT_SAVER_PROVIDER as SubAgentProvider;
  }
  if (process.env.CONTEXT_SAVER_MODEL) {
    env.subAgentModel = process.env.CONTEXT_SAVER_MODEL;
  }
  if (process.env.CONTEXT_SAVER_ENDPOINT) {
    env.subAgentEndpoint = process.env.CONTEXT_SAVER_ENDPOINT;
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

    // 检测项目根标识
    const rootMarkers = [".git", "package.json", ".claude"];
    if (rootMarkers.some((m) => existsSync(join(dir, m)))) {
      return candidate; // 即使不存在也返回路径
    }

    const parent = join(dir, "..");
    if (parent === dir) break; // 到达根目录
    dir = parent;
  }
  return null;
}

// 避免循环导入，直接使用 writeFileSync
import { writeFileSync } from "node:fs";
