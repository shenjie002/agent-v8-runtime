import { describe, it } from "node:test";
import * as assert from "node:assert";
import { ContextManager } from "../runtime/ContextManager";
import { Message } from "../types";

describe("ContextManager", () => {
  it("should separate hot messages from compressed summary", () => {
    const manager = new ContextManager({ maxHotMessages: 4 });
    const messages: Message[] = [
      { role: "system", content: "system-1" },
      { role: "user", content: "user-1" },
      { role: "assistant", content: "assistant-1" },
      { role: "user", content: "user-2" },
      { role: "assistant", content: "assistant-2" },
      { role: "user", content: "user-3" },
    ];

    for (const message of messages) {
      manager.addMessage(message);
    }

    const snapshot = manager.snapshot();
    assert.ok(manager.shouldCompact());
    manager.compact();

    const compacted = manager.snapshot();
    assert.strictEqual(snapshot.hotMessages.length, 4);
    assert.ok(compacted.summary);
    assert.strictEqual(compacted.hotMessages.length, 4);
    assert.ok(compacted.summary!.includes("user-1"));
  });
});
