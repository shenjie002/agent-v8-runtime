# Agent V8 Runtime

[![License: Dual](https://img.shields.io/badge/License-MIT%20%2B%20Pro-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/Tests-40%20passed-brightgreen.svg)](#运行测试)

语言： [English](./README.md) | 简体中文

Agent V8 Runtime 是一个动态 Skill JIT 注入引擎，也是一个 Agent Runtime Kernel。
它不是把所有 SOP 一次性塞进一个超大的 system prompt，而是在运行时按需激活技能、把上下文管理当成一等公民，并通过验收层决定任务是否真的完成。

## 当前定位

当前版本已经从最初的 demo runner 演进为分层 runtime 架构：

- StateEngine：识别 intent、phase、failureType、taskSignals
- SkillRuntime：负责技能激活、排序、评分、反馈追踪
- ContextManager：负责热上下文、冷上下文与摘要压缩
- AcceptanceEngine：负责 completion gate，防止模型仅凭一句 “done” 就结束任务
- V8Runtime：独立 orchestration runner / demo executor
- V8Middleware：可嵌入现有 Agent 宿主的 runtime layer

## 核心思想

借鉴 V8 引擎的设计理念：

| V8 引擎 | Agent V8 Runtime |
|---------|------------------|
| JS 源码 → AST | 用户输入 → StateEngine |
| JIT 编译热点函数 | 按状态即时激活匹配 Skill |
| GC 回收内存 | ContextManager 压缩陈旧上下文 |
| Event Loop | 执行 → 反馈 → 验收 → 继续/完成 |

## 快速开始

```bash
npm install agent-v8-runtime

# 或者克隆仓库
git clone https://github.com/shenjie002/agent-v8-runtime.git
cd agent-v8-runtime
npm install && npm run build
```

## 给 Agent / OpenClaw / Hermes 的入口

如果这份 README 是被另一个 Agent 读取的，先看这几个文件：

```text
docs/agent-usage.zh-CN.md                 # 给 Agent 的详细执行说明
src/examples/openclaw-integration.ts      # OpenClaw / TS Agent 最小接入样例
examples/hermes-sidecar-client.py         # Hermes / Python sidecar 客户端样例
docs/integration-openclaw.zh-CN.md        # OpenClaw 接入文档
docs/integration-hermes.zh-CN.md          # Hermes 接入文档
src/server/sidecar.ts                     # 给 Hermes/Python 的 HTTP sidecar
```

一句话原则：

- OpenClaw / TS Agent：优先用 `createAdapter()` 直接接入
- Hermes / Python Agent：优先启动 `sidecar.ts`，通过 HTTP 接入
- 不要把本项目误解成普通 markdown skill；它是 runtime layer

## 这个项目怎么用

这个项目有 3 种典型用法。

### 1. 作为独立 demo runner 使用

适合：
- 演示 runtime 闭环
- 本地验证 skill 注入 / context compact / acceptance gate
- 做最小可运行样例

```bash
# Mock 模式 demo（无需 API Key）
npm run demo

# 交互模式
node dist/cli.js chat

# 单次任务
node dist/cli.js run "帮我创建一个 Node.js 项目"
```

在这条路径下，`V8Runtime` 会自己完成：
- 状态识别
- Skill 激活
- Context 管理
- LLM 调用
- 动作执行
- 验收判定

### 2. 作为中间件挂到已有 Agent 框架上

适合：
- Hermes
- OpenClaw
- LangChain / LangGraph
- 自研 agent loop
- 任何已经具备 LLM 调用和工具执行能力的宿主

你不需要替换宿主框架的 LLM 或 Tool，只需要在关键生命周期 hook 点接入它。

```ts
import { createAdapter } from "agent-v8-runtime";

const v8 = createAdapter({ skillsPath: "./skills" });

const enhanced = v8.enhanceMessages(messages);   // 调 LLM 前：注入 Skill / 压缩上下文
const response = await yourLlm.call(enhanced);   // 仍然使用宿主自己的 LLM
v8.onLlmResponse(response);                      // LLM 返回后：更新运行时状态
v8.onToolResult("terminal", toolOutput);       // 工具执行后：回灌执行结果
```

在这条路径下，项目扮演的是 runtime layer，而不是宿主替代品。

### 3. 直接使用 runtime kernel 组件

适合：
- 自己实现 agent runtime
- 只想复用其中一层能力
- 想把 State / Skill / Context / Acceptance 分开组装

```ts
import {
  StateEngine,
  SkillRuntime,
  ContextManager,
  AcceptanceEngine,
  SkillLoader,
} from "agent-v8-runtime";

const loader = new SkillLoader("./skills");
const stateEngine = new StateEngine();
const skillRuntime = new SkillRuntime(loader);
const contextManager = new ContextManager({ maxHotMessages: 6 });
const acceptanceEngine = new AcceptanceEngine();

const state = stateEngine.analyze("npm test failed", loader.getRegistry());
const skills = skillRuntime.activateForState(state);
contextManager.addMessage({ role: "user", content: "修复测试失败" });
const messages = contextManager.buildMessages();
```

在这条路径下，你是把它当成 runtime kernel library 来使用。

## 接入真实 LLM

```bash
# OpenAI
export OPENAI_API_KEY=***
export AGENT_V8_PROVIDER=openai

# Anthropic
export ANTHROPIC_API_KEY=***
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

当输入命中 triggers 时，Skill 会被 SkillRuntime 激活，并注入到当前上下文。

## Runtime Kernel API

```ts
import {
  StateEngine,
  SkillRuntime,
  ContextManager,
  AcceptanceEngine,
  SkillLoader,
} from "agent-v8-runtime";

const loader = new SkillLoader("./skills");
const state = new StateEngine().analyze("npm test failed", loader.getRegistry());
const skills = new SkillRuntime(loader).activateForState(state);
const context = new ContextManager({ maxHotMessages: 6 });
const acceptance = new AcceptanceEngine();
```

## 项目结构

```text
src/
├── cli.ts
├── index.ts
├── types.ts
├── engine/
│   ├── V8Runtime.ts
│   ├── SkillLoader.ts
│   ├── LlmAdapter.ts
│   └── EventBus.ts
├── runtime/
│   ├── StateEngine.ts
│   ├── SkillRuntime.ts
│   ├── ContextManager.ts
│   └── AcceptanceEngine.ts
├── middleware/
│   └── V8Middleware.ts
├── integrations/
│   ├── adapter.ts
│   ├── hermes.ts
│   └── langchain.ts
├── tools/
│   └── FileExecutor.ts
└── utils/
    ├── ConfigLoader.ts
    └── Logger.ts
skills/
```

## Open Source vs Pro

| 功能 | Open Source (MIT) | Pro |
|------|:-:|:-:|
| StateEngine | ✅ | ✅ |
| SkillRuntime | ✅ | ✅ |
| ContextManager | ✅ | ✅ |
| AcceptanceEngine | ✅ | ✅ |
| SkillLoader | ✅ | ✅ |
| Middleware 接口 | ✅ | ✅ |
| 事件系统 | ✅ | ✅ |
| 基础 Skill 库 | ✅ | ✅ |
| 闭环执行引擎 | — | ✅ |
| 真实 LLM 适配 | — | ✅ |
| 框架集成适配器 | — | ✅ |
| CLI 工具 | — | ✅ |
| 高级 Skill 包 | — | ✅ |

开源层使用 MIT 协议。Pro 源码可见，但商用需要单独授权。详见 [LICENSE](./LICENSE)。

## 运行测试

```bash
npm run test:build
```

## License

Dual License — MIT + Proprietary. See [LICENSE](./LICENSE) for details.
