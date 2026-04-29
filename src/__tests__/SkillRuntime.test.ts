import { describe, it } from "node:test";
import * as assert from "node:assert";
import * as path from "path";
import { SkillLoader } from "../engine/SkillLoader";
import { SkillRuntime } from "../runtime/SkillRuntime";
import { StateEngine } from "../runtime/StateEngine";

const SKILLS_PATH = path.join(__dirname, "../../skills");

describe("SkillRuntime", () => {
  it("should activate matched skills and keep highest-priority order", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = new StateEngine().analyze(
      "Error: SyntaxError at line 42, npm test failed",
      loader.getRegistry()
    );
    const runtime = new SkillRuntime(loader);

    const skills = runtime.activateForState(state);
    const active = runtime.getActiveSkills();

    assert.ok(skills.length >= 2);
    assert.strictEqual(active[0].meta.priority >= active[1].meta.priority, true);
    assert.ok(active.some((skill) => skill.meta.key === "react_compile_error"));
    assert.ok(active.some((skill) => skill.meta.key === "test_failure_debug"));
  });

  it("should track activation feedback and update score", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = new StateEngine().analyze("3 tests FAILED", loader.getRegistry());
    const runtime = new SkillRuntime(loader);

    runtime.activateForState(state);
    const before = runtime.getActivation("test_failure_debug");
    runtime.recordFeedback("test_failure_debug", false);
    const after = runtime.getActivation("test_failure_debug");

    assert.ok(before);
    assert.ok(after);
    assert.strictEqual(after!.failures, before!.failures + 1);
    assert.ok(after!.score < before!.score);
  });
});
