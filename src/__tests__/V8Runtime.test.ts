import { describe, it } from "node:test";
import * as assert from "node:assert";
import { V8Runtime } from "../engine/V8Runtime";
import { RuntimeConfig } from "../types";
import * as path from "path";
import * as fs from "fs";

const TEST_WORK_DIR = path.join(__dirname, "../../.test-sandbox");

function getConfig(overrides: Partial<RuntimeConfig> = {}): RuntimeConfig {
  const { llm: llmOverrides, ...restOverrides } = overrides;

  return {
    llm: {
      provider: "mock",
      ...(llmOverrides || {}),
    },
    maxContextRounds: 10,
    maxRetries: 10,
    maxHotMessages: 8,
    workDir: TEST_WORK_DIR,
    logLevel: "warn",
    skillsPath: path.join(__dirname, "../../skills"),
    ...restOverrides,
  };
}

function cleanup(): void {
  if (fs.existsSync(TEST_WORK_DIR)) {
    fs.rmSync(TEST_WORK_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_WORK_DIR, { recursive: true });
}

describe("V8Runtime", () => {
  it("should complete a full mock task loop", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());

    let taskCompleted = false;
    engine.events.on("task:complete", () => { taskCompleted = true; });

    const result = await engine.run("创建一个 JS 项目并跑通测试");

    assert.ok(result.success, "Task should succeed");
    assert.ok(result.rounds >= 3, `Expected at least 3 rounds, got ${result.rounds}`);
    assert.ok(taskCompleted, "task:complete event should fire");
  });

  it("should emit round events", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());

    let roundCount = 0;
    engine.events.on("round:start", () => { roundCount++; });

    await engine.run("创建一个 JS 项目并跑通测试");
    assert.ok(roundCount >= 3, `Expected at least 3 round events, got ${roundCount}`);
  });

  it("should emit skill:loaded events when skills are injected", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());

    let skillsLoaded = false;
    engine.events.on("skill:loaded", () => { skillsLoaded = true; });

    await engine.run("创建一个 JS 项目并跑通测试");
    assert.ok(skillsLoaded, "skill:loaded event should fire during debug round");
  });

  it("should emit acceptance:checked events", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());

    let acceptanceChecks = 0;
    engine.events.on("acceptance:checked", () => { acceptanceChecks++; });

    await engine.run("创建一个 JS 项目并跑通测试");
    assert.ok(acceptanceChecks >= 1, "acceptance:checked should fire");
  });

  it("should compact context when hot window is small", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig({ maxHotMessages: 3 }));

    let compacted = false;
    engine.events.on("context:compacted", () => { compacted = true; });

    await engine.run("创建一个 JS 项目并跑通测试");
    assert.ok(compacted, "context:compacted should fire when hot window is small");
  });

  it("should actually create files in workDir", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());
    await engine.run("创建一个 JS 项目并跑通测试");

    const projectDir = path.join(TEST_WORK_DIR, "sandbox_project");
    assert.ok(fs.existsSync(projectDir), "sandbox_project dir should exist");
    assert.ok(fs.existsSync(path.join(projectDir, "src/math.js")), "math.js should exist");
    assert.ok(fs.existsSync(path.join(projectDir, "test/math.test.js")), "math.test.js should exist");
  });

  it("should reset state correctly", async () => {
    cleanup();
    const engine = new V8Runtime(getConfig());
    await engine.run("创建一个 JS 项目并跑通测试");

    assert.ok(engine.getContextLength() > 0);
    engine.reset();
    assert.strictEqual(engine.getContextLength(), 0);
  });
});
