#!/usr/bin/env python3
"""
Hermes / Python Agent 调用 Agent V8 Runtime sidecar 的最小示例。

先启动 sidecar：

  cd /Users/shenjie/cursorIDE/runtime-agnetskillv8/agent-v8-runtime
  npm run build
  node dist/server/sidecar.js

再运行：

  python3 examples/hermes-sidecar-client.py
"""

from __future__ import annotations

import json
import urllib.request
from typing import Any

SIDECAR_URL = "http://127.0.0.1:8787"
SESSION_ID = "hermes-demo-session"


def post(path: str, payload: dict[str, Any]) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        SIDECAR_URL + path,
        data=data,
        headers={"content-type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.loads(response.read().decode("utf-8"))


def call_hermes_llm(messages: list[dict[str, str]]) -> str:
    # 这里替换成 Hermes 自己的 LLM 调用。
    last = messages[-1]["content"] if messages else ""
    return f"Hermes LLM received: {last}"


def execute_hermes_tool(tool_name: str, args: dict[str, Any]) -> str:
    # 这里替换成 Hermes 自己的工具执行。
    if tool_name == "terminal":
        return "AssertionError: expected 1 actual 2, test failed"
    return f"tool {tool_name} executed with {args}"


def main() -> None:
    messages = [
        {"role": "system", "content": "你是 Hermes Agent，负责调用 LLM 和工具。"},
        {"role": "user", "content": "帮我修复测试失败"},
    ]

    before = post("/before-llm", {"sessionId": SESSION_ID, "messages": messages})
    print("before-llm state:", before["state"])
    print("before-llm skills:", before["skills"])

    llm_response = call_hermes_llm(before["messages"])
    post("/after-llm", {"sessionId": SESSION_ID, "response": llm_response})

    tool_result = execute_hermes_tool("terminal", {"command": "npm test"})
    after_tool = post(
        "/tool-result",
        {
            "sessionId": SESSION_ID,
            "toolName": "terminal",
            "result": tool_result,
        },
    )

    print("after-tool state:", after_tool["state"])
    print("after-tool skills:", after_tool["skills"])


if __name__ == "__main__":
    main()
