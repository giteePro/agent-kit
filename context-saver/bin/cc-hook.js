#!/usr/bin/env node
// ============================================================
// cc-hook.js — Claude Code Hook 入口点
// ============================================================
// 用法：
//   node cc-hook.js post-tool-use   (在 PostToolUse Hook 中调用)
//   node cc-hook.js pre-compact     (在 PreCompact Hook 中调用)
//
// Claude Code 通过 stdin 传入 JSON，通过 exit code 控制行为：
//   exit 0 = 放行
//   exit 2 = 阻断
// ============================================================

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 从 stdin 读取 Hook 输入
function readStdin() {
  return new Promise<string>((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => { data += chunk; });
    process.stdin.on("end", () => resolve(data));
    // 如果没有 stdin 数据，5s 后超时
    setTimeout(() => resolve(data), 5000);
  });
}

async function main() {
  const command = process.argv[2];

  if (!command) {
    process.stderr.write("[ContextSaver] Error: No command specified. Use 'post-tool-use' or 'pre-compact'.\n");
    process.exit(1);
  }

  const rawInput = await readStdin();

  // 动态导入编译后的模块
  const distDir = join(__dirname, "..", "dist");

  try {
    switch (command) {
      case "post-tool-use": {
        const { handlePostToolUse } = await import(join(distDir, "adapters", "claude-code", "post-tool-use.js"));
        await handlePostToolUse(rawInput);
        break;
      }
      case "pre-compact": {
        const { handlePreCompact } = await import(join(distDir, "adapters", "claude-code", "pre-compact.js"));
        await handlePreCompact(rawInput);
        break;
      }
      default:
        process.stderr.write(`[ContextSaver] Unknown command: ${command}\n`);
        process.exit(1);
    }
  } catch (error) {
    process.stderr.write(`[ContextSaver] Hook error: ${error}\n`);
    // Hook 出错时放行，不阻断 Agent 操作
    process.exit(0);
  }
}

main();
