import { describe, it } from "node:test";
import * as assert from "node:assert";
import { loadConfig } from "../utils/ConfigLoader";

describe("ConfigLoader", () => {
  it("should return default config when no overrides", () => {
    const config = loadConfig();
    assert.strictEqual(config.llm.provider, "mock");
    assert.strictEqual(config.maxContextRounds, 10);
    assert.strictEqual(config.maxRetries, 10);
    assert.strictEqual(config.maxHotMessages, 8);
  });

  it("should merge overrides", () => {
    const config = loadConfig({
      llm: { provider: "openai", model: "gpt-4o" },
      maxRetries: 5,
      maxHotMessages: 4,
    });
    assert.strictEqual(config.llm.provider, "openai");
    assert.strictEqual(config.llm.model, "gpt-4o");
    assert.strictEqual(config.maxRetries, 5);
    assert.strictEqual(config.maxHotMessages, 4);
  });

  it("should set workDir to cwd when not specified", () => {
    const config = loadConfig();
    assert.ok(config.workDir);
    assert.strictEqual(config.workDir, process.cwd());
  });
});
