---
name: 测试失败排查
triggers: [test failed, tests failed, assert, assertion, expected, 测试失败, FAILED]
priority: 8
---

# 测试失败排查规范

## 排查步骤

1. **读取完整错误输出** — 确认哪个测试用例失败
2. **对比 expected vs actual** — 确认是业务代码 bug 还是测试写错
3. **检查测试数据** — 边界值、空值、类型是否正确
4. **修复后全量重跑** — 不要只跑单个用例，确保没有连锁影响

## 常见原因
- 断言的期望值写错（手误）
- 异步操作未正确 await
- 测试间有状态污染（共享变量未重置）
- mock 数据与实际接口不一致
