# Hermes 接入 Agent V8 Runtime

Hermes 是 Python Agent，Agent V8 Runtime 是 TypeScript/Node 包。
推荐不要强行移植核心逻辑，而是通过 Node sidecar 接入。

## 架构

```text
Hermes Python Agent
  -> HTTP
Agent V8 Runtime sidecar
  -> createAdapter / V8Middleware
```

Hermes 仍然负责：

- LLM 调用
- 工具执行
- CLI / TUI / 会话管理

Agent V8 Runtime sidecar 负责：

- 调 LLM 前增强 messages
- LLM 返回后更新状态
- 工具执行后回灌结果，影响下一轮 skill 激活

## 启动 sidecar

```bash
cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
npm run build
node dist/server/sidecar.js
```

环境变量：

```bash
AGENT_V8_SIDECAR_HOST=127.0.0.1
AGENT_V8_SIDECAR_PORT=8787
AGENT_V8_SKILLS_PATH=./skills
AGENT_V8_MAX_CONTEXT_MESSAGES=30
AGENT_V8_LOG_LEVEL=info
```

## API

### GET /health

返回：

```json
{"ok": true, "service": "agent-v8-runtime-sidecar"}
```

### POST /before-llm

输入：

```json
{
  "sessionId": "hermes-session-1",
  "messages": [
    {"role": "user", "content": "帮我修复测试失败"}
  ]
}
```

输出：

```json
{
  "ok": true,
  "messages": [],
  "state": {},
  "skills": []
}
```

### POST /after-llm

输入：

```json
{
  "sessionId": "hermes-session-1",
  "response": "LLM 输出"
}
```

### POST /tool-result

输入：

```json
{
  "sessionId": "hermes-session-1",
  "toolName": "terminal",
  "result": "test failed"
}
```

## Python 客户端示例

```text
examples/hermes-sidecar-client.py
```

运行：

```bash
python3 examples/hermes-sidecar-client.py
```

## Hermes 接入伪代码

```python
enhanced = post("/before-llm", {
    "sessionId": session_id,
    "messages": messages,
})

llm_response = call_llm(enhanced["messages"])

post("/after-llm", {
    "sessionId": session_id,
    "response": llm_response,
})

tool_result = execute_tool(tool_name, tool_args)

post("/tool-result", {
    "sessionId": session_id,
    "toolName": tool_name,
    "result": tool_result,
})
```

## 注意

- 每个 Hermes 会话要用稳定的 `sessionId`，sidecar 会按 session 保存 adapter 状态。
- 非 `system/user/assistant` 的 role 会被 sidecar 转成 assistant 文本，例如 `[tool] ...`。
- sidecar 是跨语言集成层，不应接管 Hermes 的 LLM 或工具系统。
