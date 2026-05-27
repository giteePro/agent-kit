#!/bin/bash
# Hooks 模板 — 放到项目的 .claude/hooks/ 目录下
#
# Claude Code 支持在以下事件触发钩子：
#   PreToolUse  — 工具执行前
#   PostToolUse — 工具执行后
#   Notification — 通知时
#   Stop        — 会话结束时
#
# 在 .claude/settings.json 中配置：
# {
#   "hooks": {
#     "PreToolUse": [
#       { "command": "bash .claude/hooks/pre-tool.sh" }
#     ]
#   }
# }

# 示例：在写入 .env 文件时阻止
# if [[ "$TOOL_NAME" == "Write" && "$FILE_PATH" == *".env"* ]]; then
#   echo "Blocked: .env file write"
#   exit 1
# fi

# 示例：编辑后自动格式化
# if [[ "$TOOL_NAME" == "Edit" ]]; then
#   npx prettier --write "$FILE_PATH" 2>/dev/null
# fi

echo "Hook executed: $0"
