---
name: React/JS 编译错误排查
triggers: [SyntaxError, Failed to compile, TypeError, ReferenceError, compile error, Unexpected token]
priority: 10
---

# 编译错误排查规范

## 排查步骤

1. **定位错误文件和行号** — 从错误堆栈中提取文件路径和行号
2. **读取错误上下文** — 读取报错行前后 10 行代码
3. **常见原因检查清单**：
   - JSX 语法未正确闭合（缺少 `/>` 或 `</Tag>`）
   - 导入路径错误（大小写、相对路径）
   - TypeScript 类型不匹配
   - 缺少依赖（检查 `package.json`）
   - 字符串引号未闭合
   - 括号/花括号不匹配
4. **修复后验证** — 重新执行确认错误消失

## 注意事项
- 不要盲目删除报错代码，先理解上下文
- 如果是类型错误，优先检查接口定义而非加 `any`
- 一次只修一个错误，修完立即验证
