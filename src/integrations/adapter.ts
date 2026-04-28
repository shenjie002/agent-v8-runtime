/**
 * 通用 Agent 框架集成适配器
 *
 * 不管你用什么框架（Hermes、OpenClaw、AutoGen、CrewAI、自研），
 * 只要你的 Agent 有 "调 LLM" 和 "执行工具" 两个步骤，
 * 就可以用这个适配器把 V8 Skill JIT 注入能力接进去。
 */

import { createV8Middleware, V8Middleware, MiddlewareConfig } from "../middleware/V8Middleware";
import { Message, Skill, ASTState } from "../types";

/**
 * 框架需要实现的接口
 * V8 不关心你怎么调 LLM、怎么执行工具，只需要你在关键节点通知它
 */
export interface AgentFrameworkAdapter {
  /** 框架在调 LLM 之前调用，获取增强后的 messages */
  enhanceMessages(messages: Message[]): Message[];

  /** 框架在 LLM 返回后调用 */
  onLlmResponse(response: string): void;

  /** 框架在工具执行后调用 */
  onToolResult(toolName: string, result: string): void;

  /** 获取当前 V8 分析出的状态 */
  getCurrentState(): ASTState;

  /** 获取当前注入的 Skills（框架可以用来做日志/监控） */
  getInjectedSkills(): Skill[];

  /** 底层中间件（高级用法） */
  middleware: V8Middleware;
}

/**
 * 创建通用适配器
 *
 * 用法：
 *   const adapter = createAdapter({ skillsPath: './skills' });
 *
 *   // 在你的 agent loop 中：
 *   const messages = adapter.enhanceMessages(originalMessages);
 *   const response = await yourLlm.call(messages);
 *   adapter.onLlmResponse(response);
 *   const toolResult = await yourTool.execute(parsed);
 *   adapter.onToolResult('terminal', toolResult);
 */
export function createAdapter(config?: MiddlewareConfig): AgentFrameworkAdapter {
  const v8 = createV8Middleware(config);

  return {
    enhanceMessages(messages: Message[]): Message[] {
      return v8.beforeLlmCall(messages);
    },

    onLlmResponse(response: string): void {
      v8.afterLlmCall([], response);
    },

    onToolResult(toolName: string, result: string): void {
      v8.feedContext(`[${toolName}] ${result}`);
    },

    getCurrentState(): ASTState {
      return v8.getState();
    },

    getInjectedSkills(): Skill[] {
      return v8.getActiveSkills();
    },

    middleware: v8,
  };
}
