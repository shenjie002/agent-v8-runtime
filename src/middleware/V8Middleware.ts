/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
import { Message, Skill, ASTState } from "../types";
import { SkillLoader } from "../engine/SkillLoader";
import { EventBus } from "../engine/EventBus";
import { StateEngine } from "../runtime/StateEngine";
import { SkillRuntime } from "../runtime/SkillRuntime";
import { ContextManager } from "../runtime/ContextManager";
import { getLogger } from "../utils/Logger";

export interface V8Middleware {
  beforeLlmCall(messages: Message[]): Message[];
  afterLlmCall(messages: Message[], response: string): void;
  feedContext(input: string): void;
  getState(): ASTState;
  getActiveSkills(): Skill[];
  events: EventBus;
}

export interface MiddlewareConfig {
  skillsPath?: string;
  maxContextMessages?: number;
  logLevel?: "debug" | "info" | "warn" | "error";
}

export class V8MiddlewareImpl implements V8Middleware {
  private skillLoader: SkillLoader;
  private stateEngine: StateEngine;
  private skillRuntime: SkillRuntime;
  private contextManager: ContextManager;
  private currentState: ASTState = { intent: "coding", phase: "coding", taskSignals: [], confidence: 0.35, requiredSkillKeys: [] };
  private activeSkills: Skill[] = [];
  private contextBuffer: string[] = [];
  private maxContext: number;
  public events: EventBus;
  private log = getLogger();

  constructor(config: MiddlewareConfig = {}) {
    this.skillLoader = new SkillLoader(config.skillsPath);
    this.stateEngine = new StateEngine();
    this.skillRuntime = new SkillRuntime(this.skillLoader);
    this.maxContext = config.maxContextMessages || 20;
    this.contextManager = new ContextManager({ maxHotMessages: this.maxContext });
    this.events = new EventBus();
    if (config.logLevel) {
      this.log.setLevel(config.logLevel);
    }
  }

  public beforeLlmCall(messages: Message[]): Message[] {
    const recentContext = this.extractRecentContext(messages);
    const fullContext = [...this.contextBuffer, recentContext].join("\n");

    this.currentState = this.stateEngine.analyze(fullContext, this.skillLoader.getRegistry());
    this.activeSkills = this.skillRuntime.activateForState(this.currentState);

    this.log.debug("V8MW", `状态: ${this.currentState.intent}, 技能: ${this.activeSkills.map((s) => s.meta.key).join(", ") || "无"}`);

    if (this.activeSkills.length > 0) {
      this.events.emit("skill:loaded", { skills: this.activeSkills, state: this.currentState });
      this.events.emit("skill:activated", { skills: this.activeSkills, state: this.currentState });
    }

    if (this.activeSkills.length === 0) {
      return this.maybeCompressContext(messages);
    }

    const skillContent = this.buildSkillInjection(this.activeSkills);
    const skillMessage: Message = {
      role: "system",
      content: skillContent,
    };

    const result = [...messages];
    const firstUserIdx = result.findIndex((m) => m.role === "user");
    if (firstUserIdx >= 0) {
      result.splice(firstUserIdx, 0, skillMessage);
    } else {
      result.push(skillMessage);
    }

    return this.maybeCompressContext(result);
  }

  public afterLlmCall(_messages: Message[], response: string): void {
    this.contextBuffer.push(response.slice(0, 500));
    if (this.contextBuffer.length > 5) {
      this.contextBuffer = this.contextBuffer.slice(-5);
    }
  }

  public feedContext(input: string): void {
    this.contextBuffer.push(input.slice(0, 1000));
    if (this.contextBuffer.length > 5) {
      this.contextBuffer = this.contextBuffer.slice(-5);
    }
    const fullContext = this.contextBuffer.join("\n");
    this.currentState = this.stateEngine.analyze(fullContext, this.skillLoader.getRegistry());
    for (const key of this.currentState.requiredSkillKeys) {
      this.skillRuntime.recordFeedback(key, !/error|failed|exception|失败/i.test(input));
    }
    this.log.debug("V8MW", `feedContext 更新状态: ${this.currentState.intent}`);
  }

  public getState(): ASTState {
    return { ...this.currentState };
  }

  public getActiveSkills(): Skill[] {
    return [...this.activeSkills];
  }

  private extractRecentContext(messages: Message[]): string {
    return messages
      .slice(-3)
      .map((m) => m.content.slice(0, 500))
      .join("\n");
  }

  private buildSkillInjection(skills: Skill[]): string {
    const parts = ["### [V8 Runtime JIT] 以下规范已根据当前上下文自动注入 ###"];
    for (const skill of skills) {
      parts.push(`\n--- ${skill.meta.name} (priority: ${skill.meta.priority}) ---`);
      parts.push(skill.content);
    }
    parts.push("\n### [End V8 JIT] 请参考以上规范执行当前任务 ###");
    return parts.join("\n");
  }

  private maybeCompressContext(messages: Message[]): Message[] {
    this.contextManager.setMessages(messages);
    if (this.contextManager.shouldCompact()) {
      this.events.emit("gc:run", { round: messages.length });
      this.log.info("V8MW", `上下文 ${messages.length} 条，建议压缩（阈值 ${this.maxContext}）`);
      const snapshot = this.contextManager.compact();
      this.events.emit("context:compacted", { round: messages.length, summary: snapshot.summary });
      return this.contextManager.buildMessages();
    }
    return messages;
  }
}

export function createV8Middleware(config?: MiddlewareConfig): V8Middleware {
  return new V8MiddlewareImpl(config);
}
