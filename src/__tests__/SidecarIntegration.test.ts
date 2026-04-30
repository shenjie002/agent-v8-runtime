import { describe, it } from "node:test";
import * as assert from "node:assert";
import { createAdapter } from "../integrations/adapter";
import { createSidecarApp, normalizeMessages } from "../server/sidecar";
import { Message } from "../types";
import * as path from "path";

const SKILLS_PATH = path.join(__dirname, "../../skills");

describe("sidecar normalizeMessages", () => {
  it("should coerce unknown roles into assistant messages", () => {
    const messages = normalizeMessages([
      { role: "system", content: "base" },
      { role: "tool", content: "npm test failed" },
      { role: "user", content: 123 },
      null,
    ]);

    assert.deepStrictEqual(messages, [
      { role: "system", content: "base" },
      { role: "assistant", content: "[tool] npm test failed" },
      { role: "user", content: "123" },
    ]);
  });
});

describe("sidecar app", () => {
  it("should expose health handler", async () => {
    const app = createSidecarApp({ skillsPath: SKILLS_PATH });
    const result = await app.handle("GET", "/health", undefined);

    assert.strictEqual(result.status, 200);
    assert.deepStrictEqual(result.body, { ok: true, service: "agent-v8-runtime-sidecar" });
  });

  it("should keep adapter state by session id", async () => {
    const app = createSidecarApp({ skillsPath: SKILLS_PATH, maxContextMessages: 30 });

    const before = await app.handle("POST", "/before-llm", {
      sessionId: "s1",
      messages: [{ role: "user", content: "SyntaxError: Unexpected token" }],
    });

    assert.strictEqual(before.status, 200);
    assert.ok(Array.isArray(before.body.messages));
    assert.ok(before.body.messages.length > 1);
    assert.ok(before.body.skills.some((name: string) => name.includes("编译错误")));

    const after = await app.handle("POST", "/after-llm", {
      sessionId: "s1",
      response: "我会修复这个语法错误",
    });
    assert.deepStrictEqual(after.body, { ok: true });

    const tool = await app.handle("POST", "/tool-result", {
      sessionId: "s1",
      toolName: "terminal",
      result: "npm test: 3 passed, 0 failed",
    });

    assert.strictEqual(tool.status, 200);
    assert.strictEqual(tool.body.ok, true);
    assert.ok(tool.body.state.intent);
  });

  it("should return 404 for unknown route", async () => {
    const app = createSidecarApp({ skillsPath: SKILLS_PATH });
    const result = await app.handle("POST", "/missing", {});

    assert.strictEqual(result.status, 404);
    assert.strictEqual(result.body.ok, false);
  });
});

describe("OpenClaw style adapter integration", () => {
  it("should enhance messages before llm and update state after tool result", async () => {
    const v8 = createAdapter({ skillsPath: SKILLS_PATH, logLevel: "warn" });
    const messages: Message[] = [{ role: "user", content: "帮我修复 FAILED 测试" }];

    const enhancedMessages = v8.enhanceMessages(messages);
    const response = "我先定位失败断言，再最小修复。";
    v8.onLlmResponse(response);
    v8.onToolResult("terminal", "AssertionError: expected 1 actual 2, test failed");

    assert.ok(enhancedMessages.length > messages.length);
    assert.strictEqual(v8.getCurrentState().intent, "debugging");
    assert.ok(v8.getCurrentState().requiredSkillKeys.includes("test_failure_debug"));
  });
});
