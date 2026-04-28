/**
 * OpenClaw / LangChain / LangGraph 集成示例
 *
 * 三种集成模式：
 * 1. 作为 LangChain 的 Callback Handler
 * 2. 作为 LangGraph 的 State Node
 * 3. 作为通用的 prompt 预处理器
 */

import { createV8Middleware, V8Middleware } from "../middleware/V8Middleware";
import { Message } from "../types";

// ===== 模式 1: LangChain Callback 风格 =====

/**
 * 适配 LangChain 的 CallbackHandler 接口
 * 在 LLM 调用前后自动注入 Skill
 */
class V8CallbackHandler {
  private v8: V8Middleware;

  constructor(skillsPath?: string) {
    this.v8 = createV8Middleware({ skillsPath });
  }

  /** LangChain 的 on_llm_start 钩子 */
  async handleLlmStart(prompts: string[]): Promise<string[]> {
    // 把 prompts 转成 Message 格式
    const messages: Message[] = prompts.map(p => ({ role: "user" as const, content: p }));
    const enhanced = this.v8.beforeLlmCall(messages);
    return enhanced.map(m => m.content);
  }

  /** LangChain 的 on_llm_end 钩子 */
  async handleLlmEnd(output: string): Promise<void> {
    this.v8.afterLlmCall([], output);
  }

  /** LangChain 的 on_tool_end 钩子 */
  async handleToolEnd(output: string): Promise<void> {
    this.v8.feedContext(output);
  }

  getMiddleware(): V8Middleware {
    return this.v8;
  }
}

// ===== 模式 2: LangGraph State Node 风格 =====

/**
 * 适配 LangGraph 的 StateGraph node
 *
 * 用法：
 *   const graph = new StateGraph({ channels: { messages: [], v8State: null } });
 *   graph.addNode("v8_inject", v8InjectNode);
 *   graph.addNode("llm", llmNode);
 *   graph.addNode("tools", toolsNode);
 *   graph.addNode("v8_feedback", v8FeedbackNode);
 *   graph.addEdge("v8_inject", "llm");
 *   graph.addEdge("llm", "tools");
 *   graph.addEdge("tools", "v8_feedback");
 *   graph.addConditionalEdge("v8_feedback", shouldContinue);
 */

interface GraphState {
  messages: Message[];
  v8Skills: string[];
  v8Intent: string;
  toolOutput?: string;
}

function createV8GraphNodes(skillsPath?: string) {
  const v8 = createV8Middleware({ skillsPath });

  /** Node 1: LLM 调用前注入 Skill */
  function v8InjectNode(state: GraphState): Partial<GraphState> {
    const enhanced = v8.beforeLlmCall(state.messages);
    const skills = v8.getActiveSkills();
    return {
      messages: enhanced,
      v8Skills: skills.map(s => s.meta.key),
      v8Intent: v8.getState().intent,
    };
  }

  /** Node 2: 工具执行后反馈给 V8 */
  function v8FeedbackNode(state: GraphState): Partial<GraphState> {
    if (state.toolOutput) {
      v8.feedContext(state.toolOutput);
    }
    return {
      v8Intent: v8.getState().intent,
      v8Skills: v8.getActiveSkills().map(s => s.meta.key),
    };
  }

  /** 条件边：根据 V8 状态决定是否继续 */
  function shouldContinue(state: GraphState): "continue" | "end" {
    const v8State = v8.getState();
    if (v8State.intent === "done") return "end";
    return "continue";
  }

  return { v8InjectNode, v8FeedbackNode, shouldContinue, v8 };
}

// ===== 模式 3: 通用 Prompt 预处理器 =====

/**
 * 最简单的集成方式 — 纯函数，不依赖任何框架
 *
 * 用法：
 *   const enhance = createPromptEnhancer('./skills');
 *   const newPrompt = enhance(originalPrompt, context);
 */
function createPromptEnhancer(skillsPath?: string) {
  const v8 = createV8Middleware({ skillsPath });

  return function enhance(prompt: string, context?: string): string {
    if (context) {
      v8.feedContext(context);
    }

    const messages: Message[] = [{ role: "user", content: prompt }];
    const enhanced = v8.beforeLlmCall(messages);

    // 把所有 system messages 的内容拼到 prompt 前面
    const injected = enhanced
      .filter(m => m.role === "system")
      .map(m => m.content)
      .join("\n\n");

    if (injected) {
      return `${injected}\n\n${prompt}`;
    }
    return prompt;
  };
}

export { V8CallbackHandler, createV8GraphNodes, createPromptEnhancer };
