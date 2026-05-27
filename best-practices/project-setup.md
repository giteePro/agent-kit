# 项目配置最佳实践

## 1. CLAUDE.md 编写指南

### 必填项
- **项目概述**：技术栈、框架、数据库
- **目录结构**：关键目录说明
- **常用命令**：dev、build、test
- **代码规则**：命名、风格、禁止事项

### 进阶项
- 已知陷阱（gotchas）和临时 workaround
- 数据库迁移策略
- 部署流程
- 测试策略

### 原则
- 写 AI 需要知道但无法从代码推断的信息
- 不写显而易见的规则（"写干净的代码"）
- 具体 > 抽象（"用 2 空格缩进" > "保持代码整洁"）
- 定期更新，保持与项目一致

## 2. 权限配置 (settings.json)

### 推荐的 allow 清单
```json
{
  "permissions": {
    "allow": [
      "Bash(npm run *)",
      "Bash(npx *)",
      "Bash(git status)",
      "Bash(git diff *)",
      "Bash(git log *)",
      "Read",
      "Edit",
      "Write"
    ]
  }
}
```

### 推荐的 deny 清单
```json
{
  "permissions": {
    "deny": [
      "Bash(rm -rf *)",
      "Bash(git push --force *)",
      "Bash(git reset --hard *)",
      "Bash(curl * | bash)"
    ]
  }
}
```

## 3. 斜杠命令设计

### 好的命令
- **单一职责**：一个命令做一件事
- **明确的输入输出**：告诉 AI 期望什么
- **可复用**：不绑定具体文件名

### 示例
```
# .claude/commands/deploy.md
构建项目并部署到生产环境。
步骤：
1. 运行 npm run build 确认构建成功
2. 检查构建产物是否正常
3. 部署前确认当前分支和状态
4. 执行部署命令
```

## 4. MCP Server 选择

### 推荐
| Server | 用途 | 安装 |
|--------|------|------|
| filesystem | 文件系统访问 | `npx @anthropic/mcp-filesystem` |
| github | GitHub 操作 | `npx @anthropic/mcp-github` |
| postgres | 数据库查询 | `npx @anthropic/mcp-postgres` |
| playwright | 浏览器测试 | 已内置 |

### 配置位置
- **全局**：`~/.claude/settings.json`
- **项目**：`.claude/settings.json`

## 5. Hooks 使用

### 常见场景
- **写入保护**：阻止修改敏感文件（.env, config）
- **自动格式化**：编辑后运行 prettier/eslint
- **通知集成**：完成时发送 Slack/钉钉通知

### 配置示例
```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|Write",
        "command": "npx prettier --write $FILE_PATH"
      }
    ]
  }
}
```
