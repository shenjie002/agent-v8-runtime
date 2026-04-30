# 给 Agent 的使用说明：如何使用 Agent V8 Runtime

这份文档不是写给终端用户看的，而是写给另一个 Agent（例如 Hermes、OpenClaw、Claude Code、Codex、LangChain Agent、自研 Agent）的。

如果你是一个 Agent，并且用户要求你：

- “使用 agent-v8-runtime”
- “把 agent-v8-runtime 接到 Hermes / OpenClaw”
- “让当前 Agent 支持 Skill JIT / runtime kernel”
- “参考 /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime 这个项目来集成”

那么请按本文档执行，而不是把它误解为普通 markdown skill 或普通 demo 项目。

固定项目路径：

```text
/Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
```

仓库名 / 包名：

```text
agent-v8-runtime
```

---

## 1. 先理解这个项目是什么

Agent V8 Runtime 的定位是：

```text
Agent Runtime Kernel + Skill JIT Middleware
```

它不是：

- 不是一个单纯的提示词文件
- 不是一个普通 Hermes skill
- 不是一个要完全替代宿主 Agent 的新 Agent
- 不是一个只能单独跑 demo 的玩具工程

它是给宿主 Agent 提供这些能力的运行时层：

- StateEngine：识别当前任务状态（coding / debugging / architecting / reviewing / accepting）
- SkillRuntime：根据状态动态激活 skill
- ContextManager：控制热上下文 / 冷上下文 / 压缩
- AcceptanceEngine：阻止模型“自说自话地 done”
- V8Middleware / createAdapter：把上述能力挂进已有 Agent 的对话循环
- sidecar：让 Python / 非 TS Agent 通过 HTTP 调用这些能力

结论：

如果宿主是 TypeScript / Node Agent，优先直接 import。
如果宿主是 Python / 非 TS Agent，优先使用 sidecar。

---

## 2. Agent 接到任务后第一步该做什么

当用户说“使用 agent-v8-runtime”时，你必须先判断宿主 Agent 属于哪种：

### 情况 A：宿主本身就是 TS / Node Agent

例如：

- OpenClaw
- 自研 Node Agent
- LangChain JS / LangGraph JS Agent

做法：

```text
直接把 agent-v8-runtime 当作本地依赖或 npm 包接入
```

### 情况 B：宿主是 Python / 非 TS Agent

例如：

- Hermes（Python 核心）
- Python-based orchestration agent
- 其他只方便发 HTTP 的系统

做法：

```text
启动 Node sidecar，然后通过 HTTP API 集成
```

不要一上来就做跨语言重写。
除非用户明确要求移植到 Python，否则不要复制一套 Python 版 StateEngine/SkillRuntime。

---

## 3. 接入前要看的文件

如果你是 Agent，接入前优先阅读这些文件：

```text
README.zh-CN.md
README.md
src/index.ts
src/middleware/V8Middleware.ts
src/integrations/adapter.ts
src/server/sidecar.ts
src/examples/openclaw-integration.ts
examples/hermes-sidecar-client.py
docs/integration-openclaw.zh-CN.md
docs/integration-hermes.zh-CN.md
skills/
```

阅读重点：

### `src/index.ts`
看它导出了什么可复用能力。

### `src/integrations/adapter.ts`
看通用 TS Agent 应该怎么接。

标准生命周期：

- enhanceMessages(messages)
- onLlmResponse(response)
- onToolResult(toolName, result)

### `src/server/sidecar.ts`
看 Python / 跨语言宿主如何走 HTTP。

标准路由：

- GET `/health`
- POST `/before-llm`
- POST `/after-llm`
- POST `/tool-result`

### `src/examples/openclaw-integration.ts`
看 TS Agent 的最小接入样板。

### `examples/hermes-sidecar-client.py`
看 Hermes / Python Agent 的最小接入样板。

---

## 4. 如果你是 OpenClaw / TS Agent，要怎么做

### 4.1 安装方式

如果在本机直接引用本地项目，优先用 file dependency：

```json
{
  "dependencies": {
    "agent-v8-runtime": "file:/Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime"
  }
}
```

或执行：

```bash
npm install /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
```

### 4.2 你要找宿主的哪几个 hook 点

在宿主代码里找到：

1. 调 LLM 前的位置
2. LLM 返回后的位置
3. 工具执行后的结果回灌位置

然后按这个模式接入：

```ts
import { createAdapter } from "agent-v8-runtime";

const v8 = createAdapter({
  skillsPath: "./skills",
  maxContextMessages: 30,
});

const enhancedMessages = v8.enhanceMessages(messages);
const response = await llm.chat(enhancedMessages);
v8.onLlmResponse(response.content ?? String(response));

const toolResult = await runTool(toolCall);
v8.onToolResult(toolCall.name, String(toolResult));
```

### 4.3 你不应该做什么

不要：

- 不要让 `V8Runtime` 接管宿主全部循环
- 不要把所有 skills 全部塞进一个超级 system prompt
- 不要把 `tool` role 原样传进当前 `Message` 类型，除非你先扩展类型

当前 `Message.role` 默认只支持：

```text
system | user | assistant
```

如果宿主消息里有 `tool` role，请先转成 assistant 文本，或改造类型定义。

### 4.4 你该如何验证自己真的接上了

至少验证以下场景：

输入：

```text
帮我修复测试失败
```

或者工具输出：

```text
AssertionError: expected 1 actual 2, test failed
```

预期：

- state.intent = `debugging`
- failureType = `test`
- active skills 里包含“测试失败排查”

项目里现成的样例：

```bash
cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
npm run build
node dist/examples/openclaw-integration.js "帮我修复测试失败"
```

---

## 5. 如果你是 Hermes / Python Agent，要怎么做

### 5.1 不要直接 import TypeScript 包

Hermes / Python Agent 不应直接尝试：

```python
import agent-v8-runtime
```

因为这是 TS/Node 项目，不是 Python 包。

正确做法：

```text
启动 Node sidecar，再通过 HTTP 调用
```

### 5.2 启动 sidecar

```bash
cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
npm install
npm run build
node dist/server/sidecar.js
```

可选环境变量：

```bash
AGENT_V8_SIDECAR_HOST=127.0.0.1
AGENT_V8_SIDECAR_PORT=8787
AGENT_V8_SKILLS_PATH=./skills
AGENT_V8_MAX_CONTEXT_MESSAGES=30
AGENT_V8_LOG_LEVEL=info
```

### 5.3 你要在 Hermes 的哪几个点调 sidecar

#### 调 LLM 前

调用：

```text
POST /before-llm
```

请求体：

```json
{
  "sessionId": "hermes-session-1",
  "messages": [
    {"role": "system", "content": "你是 Hermes Agent"},
    {"role": "user", "content": "帮我修复测试失败"}
  ]
}
```

返回里会带：

- 增强后的 messages
- 当前 state
- 当前 active skills

#### LLM 返回后

调用：

```text
POST /after-llm
```

#### 工具执行后

调用：

```text
POST /tool-result
```

### 5.4 Python 参考实现

看这个文件：

```text
examples/hermes-sidecar-client.py
```

它演示了：

- `/before-llm`
- `/after-llm`
- `/tool-result`

的完整流程。

### 5.5 你该如何验证

先启动 sidecar，再执行：

```bash
python3 examples/hermes-sidecar-client.py
```

预期：

- before-llm state 显示 `debugging`
- after-tool state 仍能保持 `debugging`
- active skills 里包含“测试失败排查”

---

## 6. 如果用户只是说“让你使用 agent-v8-runtime”是什么意思

Agent 不要误解这句话。

用户说“使用 agent-v8-runtime”，可能有三种意思：

### 含义 1：让你参考这个项目来改别的 Agent

这时你要：

- 阅读本项目结构
- 选择 direct import 或 sidecar
- 在宿主 Agent 中接入 hooks

### 含义 2：让你运行这个项目验证能力

这时你要：

```bash
cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
npm install
npm run build
npm test
npm run demo
```

### 含义 3：让你复用这个项目里的 runtime skill 机制

这时你要：

- 看 `skills/*.md` 格式
- 新增或修改 skill 文件
- 验证触发词是否能命中

不要默认把“使用 agent-v8-runtime”理解成“把 README 看一遍然后总结”。
更常见的是：

```text
把这个 runtime 真正挂进当前宿主 Agent
```

---

## 7. 运行时 skills 和 Hermes skills 不是一回事

Agent 必须分清楚两种 skill：

### A. agent-v8-runtime 项目里的 skills

位置：

```text
agent-v8-runtime/skills/*.md
```

作用：

```text
运行时被 SkillRuntime 动态激活，并注入 messages
```

### B. Hermes 自己的 skills

位置通常是：

```text
~/.hermes/skills/...
```

作用：

```text
告诉 Hermes 这个项目怎么用、怎么接、怎么维护
```

不要把这两者混为一谈。

---

## 8. 你给用户交付时应该包含什么

如果你是 Agent，并完成了接入工作，最终交付至少应包含：

1. 你选择的是哪种接入方式
   - direct import
   - sidecar

2. 你改了哪些文件

3. 用户之后如何复用
   - 怎么安装
   - 怎么启动
   - 怎么调用

4. 你如何验证通过
   - build
   - test
   - 示例运行结果

5. 有没有限制
   - role 兼容问题
   - 仅支持 TS host / 需 sidecar
   - skillsPath 需要配置

---

## 9. 直接给 Agent 的执行模板

如果用户说：

```text
请让 OpenClaw 使用 agent-v8-runtime
```

你应该按这个清单执行：

1. 打开并阅读：
   - `src/integrations/adapter.ts`
   - `src/examples/openclaw-integration.ts`
   - `docs/integration-openclaw.zh-CN.md`
2. 在 OpenClaw 项目安装本地依赖
3. 找到 OpenClaw 的 LLM 前 / LLM 后 / tool 后三个 hook 点
4. 接入 `createAdapter()`
5. 运行至少一个失败测试 / 编译错误场景验证 skill 激活
6. 向用户说明改动文件和验证结果

如果用户说：

```text
请让 Hermes 使用 agent-v8-runtime
```

你应该按这个清单执行：

1. 打开并阅读：
   - `src/server/sidecar.ts`
   - `examples/hermes-sidecar-client.py`
   - `docs/integration-hermes.zh-CN.md`
2. 构建并启动 sidecar
3. 在 Hermes 里增加 `/before-llm`、`/after-llm`、`/tool-result` 三处调用
4. 为每个会话分配稳定 sessionId
5. 用“帮我修复测试失败”场景验证 active skill 是否命中
6. 向用户说明启动方式、调用方式和验证结果

---

## 10. 最短结论

如果你是另一个 Agent，请记住：

- TS/Node 宿主：用 `createAdapter()`
- Python/Hermes 宿主：用 `sidecar.ts`
- 运行时 skills 在 `skills/`
- 给 Hermes 的说明型 skill 在 `~/.hermes/skills/`
- 不要把它当普通 prompt；它是 runtime layer

如果你不确定，先从这两个样例开始：

```text
src/examples/openclaw-integration.ts
examples/hermes-sidecar-client.py
```
