import { describe, it } from "node:test";
import * as assert from "node:assert";
import { EventBus } from "../engine/EventBus";

describe("EventBus", () => {
  it("should emit and receive events", () => {
    const bus = new EventBus();
    let received = false;
    bus.on("task:start", () => { received = true; });
    bus.emit("task:start");
    assert.ok(received);
  });

  it("should pass event data", () => {
    const bus = new EventBus();
    let data: any = null;
    bus.on("round:start", (d) => { data = d; });
    bus.emit("round:start", { round: 3 });
    assert.strictEqual(data?.round, 3);
  });

  it("should support multiple listeners", () => {
    const bus = new EventBus();
    let count = 0;
    bus.on("task:complete", () => { count++; });
    bus.on("task:complete", () => { count++; });
    bus.emit("task:complete");
    assert.strictEqual(count, 2);
  });

  it("should remove listeners with off()", () => {
    const bus = new EventBus();
    let count = 0;
    const fn = () => { count++; };
    bus.on("task:start", fn);
    bus.emit("task:start");
    bus.off("task:start", fn);
    bus.emit("task:start");
    assert.strictEqual(count, 1);
  });

  it("should not crash on listener errors", () => {
    const bus = new EventBus();
    bus.on("task:start", () => { throw new Error("boom"); });
    // Should not throw
    bus.emit("task:start");
  });
});
