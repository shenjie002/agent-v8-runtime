import { describe, it } from "node:test";
import * as assert from "node:assert";
import { createV8Middleware } from "../middleware/V8Middleware";
import { createAdapter } from "../integrations/adapter";
import { createPromptEnhancer } from "../integrations/langchain";
import { Message } from "../types";
import * as path from "path";

const SKILLS_PATH = path.join(__dirname, "../../skills");

describe("V8Middleware", () => {
  it("should inject skill when context matches triggers", () => {
    const v8 = createV8Middleware({ skillsPath: SKILLS_PATH, logLevel: "warn" });
    const messages: Message[] = [
      { role: "system", content: "你是一个开发 Agent" },
      { role: "user", content: "Error: SyntaxError at line 42, Failed to compile" },
    ];

    const enhanced = v8.beforeLlmCall(messages);

    // Should have injected a skill message
    assert.ok(enhanced.length > messages.length, "Should inject skill message");
    const skillMsg = enhanced.find(m => m.content.includes("[V8 Runtime JIT]"));
    assert.ok(skillMsg, "Should contain V8 JIT marker");
    assert.ok(skillMsg!.content.includes("排查步骤"), "Should contain SOP content");
  });

  it("should not inject when no triggers match", () => {
    const v8 = createV8Middleware({ skillsPath: SKILLS_PATH, logLevel: "warn" });
    const messages: Message[] = [
      { role: "user", content: "帮我写一个 hello world" },
    ];

    const enhanced = v8.beforeLlmCall(messages);
    assert.strictEqual(enhanced.length, messages.length, "Should not inject anything");
  });

  it("should update state after feedContext", () => {
    const v8 = createV8Middleware({ skillsPath: SKILLS_PATH, logLevel: "warn" });

    assert.strictEqual(v8.getState().intent, "coding");

    v8.feedContext("Error: TypeError cannot read property of undefined");
    assert.strictEqual(v8.getState().intent, "debugging");
  });

  it("should track state across afterLlmCall", () => {
    const v8 = createV8Middleware({ skillsPath: SKILLS_PATH, logLevel: "warn" });

    v8.afterLlmCall([], "执行 npm test 失败，3 tests FAILED");

    // Next beforeLlmCall should pick up the failure context
    const messages: Message[] = [{ role: "user", content: "继续" }];
    const enhanced = v8.beforeLlmCall(messages);

    const state = v8.getState();
    assert.ok(
      state.requiredSkillKeys.includes("test_failure_debug"),
      "Should match test failure skill from buffered context"
    );
  });

  it("should emit skill:loaded event", () => {
    const v8 = createV8Middleware({ skillsPath: SKILLS_PATH, logLevel: "warn" });
    let eventFired = false;
    v8.events.on("skill:loaded", () => { eventFired = true; });

    v8.beforeLlmCall([{ role: "user", content: "SyntaxError in app.tsx" }]);
    assert.ok(eventFired, "skill:loaded event should fire");
  });
});

describe("createAdapter", () => {
  it("should enhance messages and track tool results", () => {
    const adapter = createAdapter({ skillsPath: SKILLS_PATH, logLevel: "warn" });

    // Simulate: LLM call with error context
    const messages: Message[] = [
      { role: "user", content: "修复 SyntaxError" },
    ];
    const enhanced = adapter.enhanceMessages(messages);
    assert.ok(enhanced.length > 0);

    // Simulate: LLM response
    adapter.onLlmResponse("我来修复这个语法错误");

    // Simulate: tool execution
    adapter.onToolResult("terminal", "npm test: 3 passed, 0 failed");

    const state = adapter.getCurrentState();
    assert.ok(state.intent);
  });
});

describe("createPromptEnhancer", () => {
  it("should enhance prompt with skills when context matches", () => {
    const enhance = createPromptEnhancer(SKILLS_PATH);

    const result = enhance(
      "帮我修复这个错误",
      "Error: SyntaxError: Unexpected token"
    );

    assert.ok(result.includes("排查步骤"), "Should inject debug SOP into prompt");
    assert.ok(result.includes("帮我修复这个错误"), "Should keep original prompt");
  });

  it("should return original prompt when no skills match", () => {
    const enhance = createPromptEnhancer(SKILLS_PATH);
    const result = enhance("写一个 hello world");
    assert.strictEqual(result, "写一个 hello world");
  });
});
