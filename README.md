# Agent Kit

AI 编码智能体（Claude Code、Codex、OpenCode）的配置、规则与工具包。

## 目录结构

```
agent-kit/
├── context-saver/          # ContextSaver-Hook — 智能上下文预算管理器
│   ├── bin/                # CLI 工具 & Hook 入口
│   └── src/                # TypeScript 源码
│       ├── core/           # 核心引擎（Token 监控、审计、交接）
│       ├── monitor/        # Token 计数 & 预算追踪
│       ├── auditor/        # Sub-Agent 审计模块
│       ├── handover/       # 交接棒生成 & 持久化
│       └── adapters/       # Agent 适配器（Claude Code / Codex / OpenCode）
├── claude-code/            # Claude Code 配置模板
│   ├── CLAUDE.md.template  # 项目级指令模板
│   ├── settings.json.template # 权限与行为配置
│   ├── commands/           # 自定义斜杠命令
│   └── hooks/              # 钩子脚本模板
├── codex/                  # OpenAI Codex 配置模板
│   └── AGENTS.md.template  # Codex 指令模板
├── prompts/                # 可复用提示词模板
├── mcp/                    # MCP Server 配置模板
└── best-practices/         # 最佳实践指南
```

## ContextSaver-Hook

智能上下文预算管理器 —— 防止 AI 编码 Agent 因 Token 耗尽丢失核心上下文。

### 解决什么问题

长对话中 Agent 触发自动压缩是黑盒操作，可能丢弃核心设计决策和代码资产。ContextSaver-Hook 在 Token 即将耗尽时：

1. 主动拦截自动压缩
2. 调用 Agent 自带的快速模型（如 Claude Haiku）对对话做结构化审计
3. 自动生成精炼的"交接棒"上下文，无缝衔接新会话

### 核心设计

审计直接复用 Agent 自身的模型能力，**无需额外配置 API Key**：

- **Claude Code**：通过 Hook 系统的 `agent` 类型委托子代理审计，使用当前会话的模型
- **Codex / OpenCode**：同理复用各自 Agent 的内置模型

仅在需要使用不同提供商的模型做审计时（如用 OpenAI 模型审计 Claude 会话），才需配置额外的 API Key。

### 快速开始

```bash
# 构建
cd context-saver && npm install && npm run build

# 在目标项目中安装 Hook
node bin/context-saver.js install --agent claude-code
```

安装后即可工作，无需额外配置。

### 可选：指定外部模型

默认使用 Agent 自带的模型做审计。如有专用的 API Key，可通过 `CONTEXT_SAVER_*` 变量覆盖：

```bash
# 使用专用 API Key（不会挤占 OPENAI_API_KEY 等其他变量）
export CONTEXT_SAVER_API_KEY="sk-your-dedicated-key"
export CONTEXT_SAVER_PROVIDER=openai       # openai | anthropic | ollama | custom
export CONTEXT_SAVER_MODEL=gpt-4o-mini     # 指定模型

# 使用 Ollama 本地模型
export CONTEXT_SAVER_PROVIDER=ollama

# 使用自定义代理端点
export CONTEXT_SAVER_ENDPOINT=http://your-proxy/v1
```

### 支持的 Agent

| Agent | 状态 | 说明 |
|-------|------|------|
| Claude Code | 已支持 | 通过 PostToolUse + PreCompact Hook 实现 |
| Codex CLI | 计划中 | Phase 3 |
| OpenCode | 计划中 | Phase 3 |

### 命令参考

```bash
context-saver install --agent claude-code   # 安装 Hook
context-saver uninstall                     # 卸载 Hook
context-saver status                        # 查看状态
context-saver config                        # 显示配置
```

详细设计文档见 [计划文件](/.claude/plans/project-spec-sleepy-peach.md)。

## 模板使用方式

将需要的模板文件复制到目标项目根目录，根据项目情况修改后使用。

```bash
# 示例：为项目添加 Claude Code 配置
cp claude-code/CLAUDE.md.template /your-project/CLAUDE.md
```

## 支持的智能体

| 智能体 | 配置文件 | 说明 |
|--------|----------|------|
| Claude Code | `CLAUDE.md` | Anthropic 的 CLI 编码助手 |
| Codex | `AGENTS.md` | OpenAI 的编码智能体 |
