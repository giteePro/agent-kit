#!/usr/bin/env node
// ============================================================
// context-saver.js — CLI 安装器 & 管理工具
// ============================================================

import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync, readFileSync, mkdirSync } from "node:fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const distDir = join(__dirname, "..", "dist");

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case "install":
      await handleInstall(args);
      break;
    case "uninstall":
      await handleUninstall();
      break;
    case "status":
      await handleStatus();
      break;
    case "config":
      await handleConfig();
      break;
    default:
      printHelp();
  }
}

async function handleInstall(args) {
  const agentFlag = args.indexOf("--agent");
  const agent = agentFlag >= 0 ? args[agentFlag + 1] : "claude-code";

  if (!["claude-code", "codex", "opencode"].includes(agent)) {
    console.error(`Unknown agent: ${agent}. Supported: claude-code, codex, opencode`);
    process.exit(1);
  }

  const projectRoot = findProjectRoot();

  // 加载/创建配置
  const { loadConfig, saveConfig } = await import(join(distDir, "core", "config.js"));
  const config = loadConfig({ agent });

  // 确保 .context-saver/ 目录
  const storageDir = resolve(projectRoot, config.storageDir);
  if (!existsSync(storageDir)) {
    mkdirSync(storageDir, { recursive: true });
  }

  // 保存配置到项目根目录
  saveConfig(config, projectRoot);
  console.log(`Config saved to ${join(projectRoot, "context-saver.config.json")}`);

  // 安装 Hook
  switch (agent) {
    case "claude-code": {
      const { installClaudeCodeHooks } = await import(
        join(distDir, "adapters", "claude-code", "settings-template.js")
      );
      const result = installClaudeCodeHooks(projectRoot, config);
      if (result.success) {
        console.log(`${result.message}`);
        console.log(`\nContextSaver is now active! It will monitor token usage and intercept auto-compact when needed.`);
        console.log(`\nConfiguration:`);
        console.log(`  Context window: ${config.maxContextTokens} tokens`);
        console.log(`  Audit threshold: ${Math.round(config.auditThreshold * 100)}%`);
        console.log(`  Warning threshold: ${Math.round(config.warningThreshold * 100)}%`);
        console.log(`  Sub-agent: ${config.subAgentProvider}/${config.subAgentModel}`);
      } else {
        console.error(`Failed: ${result.message}`);
        process.exit(1);
      }
      break;
    }
    case "codex":
      console.log("Codex adapter not yet implemented. Coming in Phase 3.");
      break;
    case "opencode":
      console.log("OpenCode adapter not yet implemented. Coming in Phase 3.");
      break;
  }
}

async function handleUninstall() {
  const projectRoot = findProjectRoot();

  const mod = await import(join(distDir, "adapters", "claude-code", "settings-template.js"));
  const result = mod.uninstallClaudeCodeHooks(projectRoot);
  if (result.success) {
    console.log(result.message);
  } else {
    console.error(`Failed: ${result.message}`);
    process.exit(1);
  }
}

async function handleStatus() {
  const projectRoot = findProjectRoot();

  const configPath = join(projectRoot, "context-saver.config.json");
  if (!existsSync(configPath)) {
    console.log("ContextSaver is not installed in this project.");
    return;
  }

  const config = JSON.parse(readFileSync(configPath, "utf-8"));
  console.log("ContextSaver Status:");
  console.log(`  Agent: ${config.agent}`);
  console.log(`  Context window: ${config.maxContextTokens} tokens`);
  console.log(`  Audit threshold: ${Math.round(config.auditThreshold * 100)}%`);
  console.log(`  Sub-agent: ${config.subAgentProvider}/${config.subAgentModel}`);

  const settingsPath = join(projectRoot, ".claude", "settings.json");
  if (existsSync(settingsPath)) {
    const settings = JSON.parse(readFileSync(settingsPath, "utf-8"));
    const hasCC = JSON.stringify(settings.hooks || {}).includes("cc-hook.js");
    console.log(`  Hooks installed: ${hasCC ? "Yes" : "No"}`);
  } else {
    console.log(`  Hooks installed: No (.claude/settings.json not found)`);
  }
}

async function handleConfig() {
  const { loadConfig } = await import(join(distDir, "core", "config.js"));
  const config = loadConfig();
  console.log(JSON.stringify(config, null, 2));
}

function findProjectRoot() {
  let dir = process.cwd();
  for (let i = 0; i < 20; i++) {
    if (
      existsSync(join(dir, ".git")) ||
      existsSync(join(dir, "package.json")) ||
      existsSync(join(dir, ".claude"))
    ) {
      return dir;
    }
    const parent = join(dir, "..");
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function printHelp() {
  console.log(`
ContextSaver-Hook - Smart Context Budget Manager

Usage:
  context-saver install --agent <agent>   Install hooks for specified agent
  context-saver uninstall                 Remove hooks from current project
  context-saver status                    Show installation status
  context-saver config                    Display current configuration

Agents:
  claude-code    Claude Code (default)
  codex          OpenAI Codex CLI (Phase 3)
  opencode       OpenCode (Phase 3)

Environment Variables:
  CONTEXT_SAVER_API_KEY      API key for sub-agent
  OPENAI_API_KEY             OpenAI API key (fallback)
  ANTHROPIC_API_KEY          Anthropic API key (fallback)
  CONTEXT_SAVER_PROVIDER     Provider: openai|anthropic|ollama|custom
  CONTEXT_SAVER_MODEL        Model name (e.g. gpt-4o-mini)
  CONTEXT_SAVER_ENDPOINT     Custom endpoint URL
  CONTEXT_SAVER_THRESHOLD    Audit threshold (default: 0.90)
  `);
}

main();
