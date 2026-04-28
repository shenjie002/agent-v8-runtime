---
name: Git Commit 规范
triggers: [commit, git push, git add, staged, 提交]
priority: 5
---

# Git Commit 规范

## Conventional Commits 格式

```
<type>(<scope>): <subject>
```

### Type 类型
- `feat`: 新功能
- `fix`: 修复 Bug
- `refactor`: 重构（不改功能）
- `docs`: 文档变更
- `test`: 测试相关
- `chore`: 构建/工具变更

### 规则
- subject 不超过 50 字符
- 一个 commit 只做一件事
- 先 `git add` 再 `git commit`
