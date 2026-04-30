# OpenClaw 接入 Agent V8 Runtime

Agent V8 Runtime 不替代 OpenClaw 的 LLM / Tool Loop，只作为 Skill JIT 中间件接入。

## 安装

在 OpenClaw 项目里：

```bash
npm install /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
```

或 package.json：

```json
{
  "dependencies": {
    "agent-v8-runtime": "file:/Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime"
  }
}
```

## 接入点

找到 OpenClaw 的 agent loop，在三个位置插入：

```ts
import { createAdapter } from "agent-v8-runtime";

const v8 = createAdapter({
  skillsPath: "./skills",
  maxContextMessages: 30,
});

// 1. 调 LLM 前
const enhancedMessages = v8.enhanceMessages(messages);

// 2. OpenClaw 自己调 LLM
const response = await llm.chat(enhancedMessages);
v8.onLlmResponse(response.content ?? String(response));

// 3. 工具执行后
const toolResult = await runTool(toolCall);
v8.onToolResult(toolCall.name, String(toolResult));
```

## 完整示例

源码示例：

```text
src/examples/openclaw-integration.ts
```

编译后运行：

```bash
cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
npm run build
node dist/examples/openclaw-integration.js "帮我修复测试失败"
```

## 注意

- OpenClaw 的 messages 如果有 `tool` role，需要先转成 assistant 文本，或扩展 Agent V8 Runtime 的 Message 类型。
- `skillsPath` 应指向宿主想使用的 skill 目录。
- 不要让 `V8Runtime` 接管 OpenClaw 的执行循环；优先使用 `createAdapter`。
