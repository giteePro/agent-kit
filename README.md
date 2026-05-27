# Agent Kit

AI 编码智能体（Claude Code、Codex 等）的配置、规则与提示词工具包。

## 目录结构

```
agent-kit/
├── claude-code/        # Claude Code 配置模板
│   ├── CLAUDE.md.template    # 项目级指令模板
│   ├── settings.json.template # 权限与行为配置
│   ├── commands/             # 自定义斜杠命令
│   └── hooks/                # 钩子脚本
├── codex/              # OpenAI Codex 配置模板
│   └── AGENTS.md.template    # Codex 指令模板
├── prompts/            # 可复用提示词模板
├── mcp/                # MCP Server 配置模板
└── best-practices/     # 最佳实践指南
```

## 使用方式

将需要的模板文件复制到目标项目根目录，根据项目情况修改后使用。

```bash
# 示例：为项目添加 Claude Code 配置
cp claude-code/CLAUDE.md.template /your-project/CLAUDE.md
# 编辑适配你的项目
```

## 支持的智能体

| 智能体 | 配置文件 | 说明 |
|--------|----------|------|
| Claude Code | `CLAUDE.md` | Anthropic 的 CLI 编码助手 |
| Codex | `AGENTS.md` | OpenAI 的编码智能体 |
