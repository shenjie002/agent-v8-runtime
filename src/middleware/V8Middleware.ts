/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
import { Message, Skill, ASTState, EngineEventData } from "../types";
import { SkillLoader } from "../engine/SkillLoader";
import { EventBus } from "../engine/EventBus";
import { getLogger } from "../utils/Logger";

/**
 * Middleware 接口
 * 框架在调 LLM 之前/之后调用这些钩子
 */
export interface V8Middleware {
  /** 在发送给 LLM 之前，增强 messages（注入 Skill、压缩上下文） */
  beforeLlmCall(messages: Message[]): Message[];

  /** 在 LLM 返回之后，分析结果（用于下一轮的状态判断） */
  afterLlmCall(messages: Message[], response: string): void;

  /** 手动喂入外部上下文（比如工具执行结果、终端输出） */
  feedContext(input: string): void;

  /** 获取当前分析出的状态 */
  getState(): ASTState;

  /** 获取当前注入的 Skills */
  getActiveSkills(): Skill[];

  /** 事件总线 */
  events: EventBus;
}

export interface MiddlewareConfig {
  skillsPath?: string;
  maxContextMessages?: number;  // 超过此数量触发 GC 建议
  logLevel?: "debug" | "info" | "warn" | "error";
}

/**
 * V8 Middleware — 可嵌入任何 Agent 框架的中间件
 *
 * 用法（以 Hermes 为例）：
 *
 *   const v8 = createV8Middleware({ skillsPath: './skills' });
 *
 *   // 在 Hermes 的 agent loop 中：
 *   const enhanced = v8.beforeLlmCall(messages);
 *   const response = await hermes.llm.call(enhanced);  // 用框架自己的 LLM
 *   v8.afterLlmCall(enhanced, response);
 *
 *   // 工具执行后：
 *   v8.feedContext(toolOutput);
 */
export class V8MiddlewareImpl implements V8Middleware {
  private skillLoader: SkillLoader;
  private currentState: ASTState = { intent: "coding", requiredSkillKeys: [] };
  private activeSkills: Skill[] = [];
  private contextBuffer: string[] = [];
  private maxContext: number;
  public events: EventBus;
  private log = getLogger();

  constructor(config: MiddlewareConfig = {}) {
    this.skillLoader = new SkillLoader(config.skillsPath);
    this.maxContext = config.maxContextMessages || 20;
    this.events = new EventBus();
    if (config.logLevel) {
      this.log.setLevel(config.logLevel);
    }
  }

  /**
   * 核心：在 messages 发给 LLM 之前，注入 JIT Skills
   *
   * 做三件事：
   * 1. 分析最近的上下文，判断当前状态
   * 2. 按需加载匹配的 Skill
   * 3. 将 Skill 内容注入到 messages 中（作为 system message）
   *
   * 不修改原数组，返回新数组
   */
  public beforeLlmCall(messages: Message[]): Message[] {
    // 1. 从最近的消息中提取上下文信号
    const recentContext = this.extractRecentContext(messages);
    const fullContext = [...this.contextBuffer, recentContext].join("\n");

    // 2. 状态分析 + Skill 匹配
    this.currentState = this.skillLoader.analyzeState(fullContext);
    this.activeSkills = this.skillLoader.loadSkills(this.currentState.requiredSkillKeys);

    this.log.debug("V8MW", `状态: ${this.currentState.intent}, 技能: ${this.activeSkills.map(s => s.meta.key).join(", ") || "无"}`);

    if (this.activeSkills.length > 0) {
      this.events.emit("skill:loaded", { skills: this.activeSkills, state: this.currentState });
    }

    // 3. 如果没有需要注入的 Skill，原样返回
    if (this.activeSkills.length === 0) {
      return this.maybeCompressContext(messages);
    }

    // 4. 构建 Skill 注入 message
    const skillContent = this.buildSkillInjection(this.activeSkills);
    const skillMessage: Message = {
      role: "system",
      content: skillContent,
    };

    // 5. 插入到 messages 中（在第一个 system message 之后，user message 之前）
    const result = [...messages];
    const firstUserIdx = result.findIndex(m => m.role === "user");
    if (firstUserIdx >= 0) {
      result.splice(firstUserIdx, 0, skillMessage);
    } else {
      result.push(skillMessage);
    }

    return this.maybeCompressContext(result);
  }

  /**
   * LLM 返回后，记录响应用于下一轮状态分析
   */
  public afterLlmCall(_messages: Message[], response: string): void {
    // 保留最近的响应片段用于状态追踪
    this.contextBuffer.push(response.slice(0, 500));
    // 只保留最近 5 条
    if (this.contextBuffer.length > 5) {
      this.contextBuffer = this.contextBuffer.slice(-5);
    }
  }

  /**
   * 喂入外部上下文（工具执行结果、终端输出等）
   * 这些会影响下一轮的状态分析和 Skill 匹配
   */
  public feedContext(input: string): void {
    this.contextBuffer.push(input.slice(0, 1000));
    if (this.contextBuffer.length > 5) {
      this.contextBuffer = this.contextBuffer.slice(-5);
    }
    // 立即更新状态
    const fullContext = this.contextBuffer.join("\n");
    this.currentState = this.skillLoader.analyzeState(fullContext);
    this.log.debug("V8MW", `feedContext 更新状态: ${this.currentState.intent}`);
  }

  public getState(): ASTState {
    return { ...this.currentState };
  }

  public getActiveSkills(): Skill[] {
    return [...this.activeSkills];
  }

  // ===== 内部方法 =====

  private extractRecentContext(messages: Message[]): string {
    // 取最后 3 条消息的内容作为分析输入
    return messages
      .slice(-3)
      .map(m => m.content.slice(0, 500))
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

  /**
   * 上下文压缩建议
   * 中间件不直接修改框架的 messages（那是框架的职责），
   * 但会在超限时发出事件，让框架决定怎么处理
   */
  private maybeCompressContext(messages: Message[]): Message[] {
    if (messages.length > this.maxContext) {
      this.events.emit("gc:run", { round: messages.length });
      this.log.info("V8MW", `上下文 ${messages.length} 条，建议压缩（阈值 ${this.maxContext}）`);
    }
    return messages;
  }
}

/**
 * 工厂函数 — 一行代码创建中间件
 */
export function createV8Middleware(config?: MiddlewareConfig): V8Middleware {
  return new V8MiddlewareImpl(config);
}
