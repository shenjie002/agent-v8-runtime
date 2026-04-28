# Agent V8 Runtime

[![License: Dual](https://img.shields.io/badge/License-MIT%20%2B%20Pro-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/Tests-30%20passed-brightgreen.svg)](#运行测试)

动态 Skill JIT 注入引擎 — 让 Agent 在运行时按需加载经验，而不是把所有 SOP 塞进 system prompt。

## 核心思想

借鉴 V8 引擎的设计理念：

| V8 引擎 | Agent V8 Runtime |
|---------|-----------------|
| JS 源码 → AST | 用户输入 → 意图解析 |
| JIT 编译热点函数 | JIT 加载匹配的 Skill |
| GC 回收内存 | Context GC 压缩对话历史 |
| Event Loop | 执行→反馈→重试 闭环 |

## 快速开始

```bash
npm install agent-v8-runtime

# 或者克隆仓库
git clone https://github.com/shenjie002/agent-v8-runtime.git
cd agent-v8-runtime
npm install && npm run build
```

### 独立运行（CLI）

```bash
# Mock 模式 demo（无需 API Key）
npm run demo

# 交互模式
node dist/cli.js chat

# 单次任务
node dist/cli.js run "帮我创建一个 Node.js 项目"
```

### 集成到现有框架（3 行代码）

```typescript
import { createAdapter } from "agent-v8-runtime";

const v8 = createAdapter({ skillsPath: "./skills" });

// 在你的 Agent Loop 中：
const enhanced = v8.enhanceMessages(messages);       // LLM 调用前：注入 Skill
const response = await yourLlm.call(enhanced);        // 用你自己的 LLM
v8.onLlmResponse(response);                          // LLM 返回后：更新状态
v8.onToolResult("terminal", toolOutput);              // 工具执行后：反馈结果
```

## 接入真实 LLM

```bash
# OpenAI
export OPENAI_API_KEY=sk-xxx
export AGENT_V8_PROVIDER=openai

# Anthropic
export ANTHROPIC_API_KEY=sk-ant-xxx
export AGENT_V8_PROVIDER=anthropic
```

## 添加自定义 Skill

在 `skills/` 目录下创建 `.md` 文件：

```markdown
---
name: 我的自定义规范
triggers: [关键词1, 关键词2, keyword3]
priority: 5
---

# SOP 正文
1. 第一步...
2. 第二步...
```

当用户输入包含 triggers 中的关键词时，该 Skill 会被自动 JIT 注入到 LLM 上下文中。

## 项目结构

```
src/
├── cli.ts                  # CLI 入口                    [Pro]
├── index.ts                # 编程 API 导出               [MIT]
├── types.ts                # 类型定义                    [MIT]
├── engine/
│   ├── V8Runtime.ts        # 核心闭环引擎                [Pro]
│   ├── SkillLoader.ts      # JIT 技能装载器              [MIT]
│   ├── LlmAdapter.ts       # LLM 适配层                  [Pro]
│   └── EventBus.ts         # 事件总线                    [MIT]
├── middleware/
│   └── V8Middleware.ts     # 框架集成中间件              [MIT]
├── integrations/
│   ├── adapter.ts          # 通用框架适配器              [Pro]
│   ├── hermes.ts           # Hermes 集成示例             [Pro]
│   └── langchain.ts        # LangChain/LangGraph 适配   [Pro]
├── tools/
│   └── FileExecutor.ts     # 执行沙箱                    [MIT]
└── utils/
    ├── ConfigLoader.ts     # 配置加载                    [MIT]
    └── Logger.ts           # 结构化日志                  [MIT]
skills/                     # 基础技能库                  [MIT]
```

## Open Source vs Pro

| 功能 | Open Source (MIT) | Pro |
|------|:-:|:-:|
| JIT Skill 装载器 | ✅ | ✅ |
| 中间件接口 | ✅ | ✅ |
| 事件系统 | ✅ | ✅ |
| 基础 Skill 库 | ✅ | ✅ |
| 闭环执行引擎 | — | ✅ |
| 真实 LLM 适配 | — | ✅ |
| 框架集成适配器 | — | ✅ |
| CLI 工具 | — | ✅ |
| 高级 Skill 库 | — | ✅ |
| 智能 Context GC | — | ✅ |

开源部分使用 MIT 协议，Pro 部分源码可查看但商用需授权。详见 [LICENSE](./LICENSE)。

## 运行测试

```bash
npm run test:build
```

## License

Dual License — MIT + Proprietary. See [LICENSE](./LICENSE) for details.
