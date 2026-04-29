import { describe, it } from "node:test";
import * as assert from "node:assert";
import { AcceptanceEngine } from "../runtime/AcceptanceEngine";
import { ActionResult, ASTState, LlmResponse } from "../types";

function getDebugState(): ASTState {
  return {
    intent: "debugging",
    phase: "debugging",
    failureType: "test",
    taskSignals: ["error", "test"],
    confidence: 0.8,
    requiredSkillKeys: ["test_failure_debug"],
    errorLog: "3 tests FAILED",
  };
}

describe("AcceptanceEngine", () => {
  it("should block completion when action results still contain failures", () => {
    const engine = new AcceptanceEngine();
    const response: LlmResponse = { thinking: "done", actions: [], done: true };
    const results: ActionResult[] = [
      {
        action: { type: "shell", command: "npm test" },
        result: "Result: 2 passed, 1 failed",
        success: false,
      },
    ];

    const accepted = engine.evaluate(getDebugState(), response, results);
    assert.strictEqual(accepted.done, false);
    assert.strictEqual(accepted.passed, false);
    assert.ok(accepted.reasons.some((reason) => reason.includes("失败")));
  });

  it("should accept completion after passing validations", () => {
    const engine = new AcceptanceEngine();
    const response: LlmResponse = { thinking: "done", actions: [{ type: "done", message: "完成" }], done: true };
    const results: ActionResult[] = [
      {
        action: { type: "shell", command: "npm test" },
        result: "Result: 6 passed, 0 failed\nAll tests passed!",
        success: true,
      },
      {
        action: { type: "done", message: "完成" },
        result: "完成",
        success: true,
      },
    ];

    const accepted = engine.evaluate(getDebugState(), response, results);
    assert.strictEqual(accepted.done, true);
    assert.strictEqual(accepted.passed, true);
    assert.ok(accepted.reasons.some((reason) => reason.includes("通过")));
  });
});
