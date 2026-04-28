/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
import { EngineEvent, EngineEventData } from "../types";

type Listener = (data: EngineEventData) => void;

/**
 * 引擎事件总线
 * 所有生命周期钩子通过这里分发
 */
export class EventBus {
  private listeners: Map<EngineEvent, Listener[]> = new Map();

  public on(event: EngineEvent, listener: Listener): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(listener);
  }

  public off(event: EngineEvent, listener: Listener): void {
    const list = this.listeners.get(event);
    if (list) {
      const idx = list.indexOf(listener);
      if (idx >= 0) list.splice(idx, 1);
    }
  }

  public emit(event: EngineEvent, data: EngineEventData = {}): void {
    const list = this.listeners.get(event);
    if (list) {
      for (const fn of list) {
        try { fn(data); } catch (e) { /* listener error shouldn't crash engine */ }
      }
    }
  }
}
