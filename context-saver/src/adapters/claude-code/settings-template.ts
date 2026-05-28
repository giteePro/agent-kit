// ============================================================
// Claude Code Settings Template — Hook 配置生成 & 安装
// ============================================================

import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import type { ContextSaverConfig } from "../../core/types.js";

// 获取当前包的实际安装路径（cc-hook.js 所在目录）
const _thisDir = join(fileURLToPath(import.meta.url), "..", "..", "..");
const BIN_DIR = resolve(_thisDir, "..", "bin");

/**
 * Claude Code Hook 配置模板
 *
 * 注入到 .claude/settings.json 的 hooks 字段中。
 * 采用追加策略：不破坏已有的 Hook 配置。
 */
export function generateHookEntries(
  projectRoot: string,
  _config: ContextSaverConfig
): Record<string, unknown> {
  // 基于 cc-hook.js 的实际安装位置计算路径
  const ccHookAbs = resolve(BIN_DIR, "cc-hook.js");
  // 生成相对于项目根目录的路径（更可移植）
  const ccHookPath = relative(projectRoot, ccHookAbs) || ccHookAbs;

  return {
    PostToolUse: [
      {
        hooks: [
          {
            type: "command",
            command: `node "${ccHookPath}" post-tool-use`,
            timeout: 5000,
          },
        ],
      },
    ],
    PreCompact: [
      {
        hooks: [
          {
            type: "command",
            command: `node "${ccHookPath}" pre-compact`,
            timeout: 30000, // 审计需要更长时间
          },
        ],
      },
    ],
  };
}

/**
 * 安装 Hook 到 .claude/settings.json
 *
 * 策略：追加而非覆盖
 * - 保留已有的 hooks
 * - 如果已存在 context-saver 的 hooks，更新它们
 * - 不触碰其他配置 (permissions, etc.)
 */
export function installClaudeCodeHooks(
  projectRoot: string,
  config: ContextSaverConfig
): { success: boolean; message: string } {
  const claudeDir = join(projectRoot, ".claude");
  const settingsPath = join(claudeDir, "settings.json");

  // 确保 .claude/ 目录存在
  if (!existsSync(claudeDir)) {
    mkdirSync(claudeDir, { recursive: true });
  }

  // 基于 cc-hook.js 的实际安装位置生成 hook 配置
  const newHooks = generateHookEntries(projectRoot, config);

  // 读取已有配置（或创建空配置）
  let settings: Record<string, unknown> = {};
  if (existsSync(settingsPath)) {
    try {
      settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
    } catch {
      settings = {};
    }
  }

  // 合并 hooks
  const existingHooks = (settings.hooks || {}) as Record<string, unknown[]>;
  const mergedHooks = { ...existingHooks };

  for (const [event, entries] of Object.entries(newHooks)) {
    const existing = mergedHooks[event] || [];
    // 过滤掉已有的 context-saver hook（通过 command 路径匹配）
    const filtered = existing.filter((entry) => {
      const hooks = (entry as { hooks?: Array<{ command?: string }> }).hooks || [];
      return !hooks.some(
        (h) => h.command && h.command.includes("cc-hook.js")
      );
    });
    mergedHooks[event] = [...filtered, ...(entries as unknown[])];
  }

  settings.hooks = mergedHooks;

  // 写回
  writeFileSync(settingsPath, JSON.stringify(settings, null, 2), "utf-8");

  return {
    success: true,
    message: `Hooks installed to ${settingsPath}`,
  };
}

/**
 * 卸载 Hook
 */
export function uninstallClaudeCodeHooks(
  projectRoot: string
): { success: boolean; message: string } {
  const settingsPath = join(projectRoot, ".claude", "settings.json");

  if (!existsSync(settingsPath)) {
    return { success: true, message: "No settings.json found, nothing to uninstall." };
  }

  try {
    const settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
    const hooks = settings.hooks as Record<string, unknown[]> | undefined;

    if (!hooks) {
      return { success: true, message: "No hooks found in settings.json." };
    }

    // 移除包含 cc-hook.js 的 hook 条目
    for (const event of Object.keys(hooks)) {
      hooks[event] = (hooks[event] || []).filter((entry) => {
        const entryHooks = (entry as { hooks?: Array<{ command?: string }> }).hooks || [];
        return !entryHooks.some(
          (h) => h.command && h.command.includes("cc-hook.js")
        );
      });
      // 清理空数组
      if (hooks[event].length === 0) {
        delete hooks[event];
      }
    }

    // 清理空 hooks 对象
    if (Object.keys(hooks).length === 0) {
      delete settings.hooks;
    }

    writeFileSync(settingsPath, JSON.stringify(settings, null, 2), "utf-8");

    return {
      success: true,
      message: `ContextSaver hooks removed from ${settingsPath}`,
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to uninstall: ${error}`,
    };
  }
}
