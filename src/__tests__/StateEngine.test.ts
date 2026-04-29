import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as path from "path";
import { SkillLoader } from "../engine/SkillLoader";
import { StateEngine } from "../runtime/StateEngine";

const SKILLS_PATH = path.join(__dirname, "../../skills");

describe("StateEngine", () => {
  it("should classify compile errors as debugging with compile failure type", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const engine = new StateEngine();

    const state = engine.analyze(
      "Error: SyntaxError at line 42, Failed to compile",
      loader.getRegistry()
    );

    assert.strictEqual(state.intent, "debugging");
    assert.strictEqual(state.phase, "debugging");
    assert.strictEqual(state.failureType, "compile");
    assert.ok(state.requiredSkillKeys.includes("react_compile_error"));
    assert.ok(state.taskSignals.includes("error"));
  });

  it("should classify architecture requests as architecting", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const engine = new StateEngine();

    const state = engine.analyze("我需要设计一个微服务架构", loader.getRegistry());

    assert.strictEqual(state.intent, "architecting");
    assert.strictEqual(state.phase, "architecting");
    assert.strictEqual(state.failureType, undefined);
    assert.ok(state.requiredSkillKeys.includes("architecture_design"));
  });

  it("should classify test failures and preserve buffered signals", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const engine = new StateEngine();

    const state = engine.analyze("执行 npm test 失败，3 tests FAILED", loader.getRegistry());

    assert.strictEqual(state.intent, "debugging");
    assert.strictEqual(state.failureType, "test");
    assert.ok(state.requiredSkillKeys.includes("test_failure_debug"));
    assert.ok(state.taskSignals.includes("test"));
  });
});
