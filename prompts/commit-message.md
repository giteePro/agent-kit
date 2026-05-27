# 提交信息生成提示词

## 用途
根据 git diff 自动生成规范的 commit message。

## 提示词

```
根据以下 git diff 生成一个 commit message。

要求：
1. 使用 Conventional Commits 格式：type(scope): description
2. type 取值：feat, fix, refactor, docs, style, test, chore, perf
3. scope 为受影响的主要模块
4. description 用中文，不超过 50 字符
5. 如果改动涉及多个类型，选择最主要的一个
6. 不要以句号结尾

只输出 commit message，不要其他内容。
```

## 示例输出

```
feat(auth): 添加 OAuth 白名单管理功能
fix(api): 修复日期筛选未包含当天数据的问题
refactor(db): 简化 Prisma 客户端初始化逻辑
```
