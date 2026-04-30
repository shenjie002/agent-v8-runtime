# AGENTS.md — Agent V8 Runtime 机器优先入口

本文件是给 AI coding agent / autonomous agent / IDE agent 读取的项目入口。

如果你是 Agent，并且当前任务涉及本仓库，请先阅读并遵守本文档。

项目路径：

```text
/Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
```

项目定位：

```text
Agent Runtime Kernel + Skill JIT Middleware
```

本项目不是普通 prompt，不是普通 markdown skill，也不是要替代宿主 Agent 的完整 Agent。
它的目标是作为 runtime layer 被 Hermes、OpenClaw、LangChain、自研 Agent 等宿主集成。

---

## 1. 必读文档

开始任何集成或修改前，先读：

```text
docs/agent-usage.zh-CN.md
```

如果任务涉及 OpenClaw / TS Agent，再读：

```text
docs/integration-openclaw.zh-CN.md
src/examples/openclaw-integration.ts
src/integrations/adapter.ts
```

如果任务涉及 Hermes / Python Agent，再读：

```text
docs/integration-hermes.zh-CN.md
src/server/sidecar.ts
examples/hermes-sidecar-client.py
```

如果任务涉及 runtime 内核，再读：

```text
src/runtime/StateEngine.ts
src/runtime/SkillRuntime.ts
src/runtime/ContextManager.ts
src/runtime/AcceptanceEngine.ts
src/middleware/V8Middleware.ts
src/types.ts
```

---

## 2. Agent 接入决策

当用户说“使用 agent-v8-runtime”或“把 agent-v8-runtime 接到某个 Agent”时，先判断宿主类型。

### TS / Node 宿主

例如 OpenClaw、自研 TS Agent、LangChain JS。

优先方案：

```ts
import { createAdapter } from "agent-v8-runtime";
```

生命周期 hook：

```text
调 LLM 前       -> v8.enhanceMessages(messages)
LLM 返回后      -> v8.onLlmResponse(response)
工具执行后      -> v8.onToolResult(toolName, result)
```

不要优先使用 `V8Runtime` 接管宿主完整循环。
宿主应继续负责自己的 LLM 调用和工具执行。

### Python / 非 TS 宿主

例如 Hermes。

优先方案：

```text
启动 Node sidecar，通过 HTTP 调用
```

sidecar 路由：

```text
GET  /health
POST /before-llm
POST /after-llm
POST /tool-result
```

不要尝试直接在 Python 中 import TypeScript 包。
除非用户明确要求移植，否则不要重写 Python 版 StateEngine / SkillRuntime。

---

## 3. 标准验证命令

修改 TypeScript 代码后必须执行：

```bash
npm run build
npm test
```

如果环境支持 rtk，优先使用：

```bash
rtk npm run build
rtk npm test
```

验证 OpenClaw / TS 示例：

```bash
npm run build
node dist/examples/openclaw-integration.js "帮我修复测试失败"
```

预期：

```text
state.intent = debugging
failureType = test
active skills 包含 测试失败排查
```

验证 Hermes / Python sidecar：

```bash
npm run build
node dist/server/sidecar.js
python3 examples/hermes-sidecar-client.py
```

预期：

```text
before-llm state.intent = debugging
after-tool state.intent = debugging
skills 包含 测试失败排查
```

---

## 4. runtime skill 与宿主 skill 的区别

必须区分：

### agent-v8-runtime 运行时 skill

位置：

```text
skills/*.md
```

作用：

```text
被 SkillRuntime 按 triggers 动态激活并注入 messages
```

格式：

```markdown
---
name: 测试失败排查
triggers: [test failed, assertion, expected, 测试失败, FAILED]
priority: 8
---

# SOP 正文
```

### Hermes / 其他 Agent 自己的 skill

例如：

```text
~/.hermes/skills/software-development/agent-v8-runtime-usage/SKILL.md
```

作用：

```text
告诉宿主 Agent 如何使用、集成、维护 agent-v8-runtime
```

不要把两者混用。

---

## 5. 修改原则

1. 保持本项目的 middleware/kernel 定位。
2. 不要把全部 skill 一次性塞进 system prompt。
3. 不要让 standalone demo runner 成为主要产品形态。
4. 新增能力时优先补测试。
5. 新增跨宿主接入时优先提供：
   - docs 文档
   - examples 示例
   - tests 验证
6. 新增外部依赖前要谨慎；sidecar 当前使用 Node 内置 `http`，避免 express 依赖。
7. 当前 `Message.role` 只支持：

```text
system | user | assistant
```

如果宿主有 `tool` role，先转为 assistant 文本，或显式扩展类型。

---

## 6. 给 Agent 的执行模板

### 用户要求：让 OpenClaw 使用 agent-v8-runtime

执行：

1. 读 `docs/agent-usage.zh-CN.md`
2. 读 `docs/integration-openclaw.zh-CN.md`
3. 读 `src/examples/openclaw-integration.ts`
4. 在 OpenClaw 中安装本地依赖或 npm 包
5. 找到 OpenClaw 的 LLM 前 / LLM 后 / tool 后 hook 点
6. 接入 `createAdapter()`
7. 用“帮我修复测试失败”验证 skill 激活
8. 运行宿主测试
9. 向用户说明改动文件、运行方式、验证结果

### 用户要求：让 Hermes 使用 agent-v8-runtime

执行：

1. 读 `docs/agent-usage.zh-CN.md`
2. 读 `docs/integration-hermes.zh-CN.md`
3. 读 `src/server/sidecar.ts`
4. 读 `examples/hermes-sidecar-client.py`
5. 构建并启动 sidecar
6. 在 Hermes 的 LLM 前 / LLM 后 / tool 后接入 HTTP 调用
7. 每个会话使用稳定 `sessionId`
8. 用“帮我修复测试失败”验证 skill 激活
9. 运行宿主测试
10. 向用户说明启动方式、调用方式、验证结果

---

## 7. 最短记忆

如果你只能记住几句话：

```text
TS/Node 宿主 -> createAdapter()
Python/Hermes 宿主 -> sidecar.ts
运行时 skills -> skills/*.md
Agent 使用说明 -> docs/agent-usage.zh-CN.md
不要把本项目当普通 prompt，它是 runtime layer
```
