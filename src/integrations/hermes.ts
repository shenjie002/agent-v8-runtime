/**
 * @license PROPRIETARY
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime Pro.
 * Commercial use requires a separate license. See LICENSE for details.
 */
/**
 * Hermes 集成示例
 *
 * 将 V8 Runtime 作为中间件嵌入 Hermes 的 Agent 循环中
 * V8 只负责 Skill JIT 注入和上下文管理，不接管 LLM 调用
 */

import { createV8Middleware } from "../middleware/V8Middleware";
import { Message } from "../types";

// ===== 模拟 Hermes 框架的接口 =====
interface HermesAgent {
  systemPrompt: string;
  messages: Message[];
  callLlm(messages: Message[]): Promise<string>;
  executeTool(name: string, args: any): Promise<string>;
}

// ===== 集成方式 1: 作为 Hermes Agent 的 Hook =====
async function hermesIntegrationExample() {
  // 1. 创建 V8 中间件
  const v8 = createV8Middleware({
    skillsPath: "./skills",
    maxContextMessages: 30,
  });

  // 2. 监听事件（可选）
  v8.events.on("skill:loaded", ({ skills }: any) => {
    console.log("[V8→Hermes] JIT 注入技能:", skills?.map((s: any) => s.meta.name));
  });
  v8.events.on("gc:run", () => {
    console.log("[V8→Hermes] 建议压缩上下文");
  });

  // 3. 模拟 Hermes 的 Agent Loop
  const agent: HermesAgent = {
    systemPrompt: "你是一个全栈开发 Agent...",
    messages: [],
    async callLlm(messages) {
      // Hermes 自己的 LLM 调用逻辑
      return "模拟 LLM 响应";
    },
    async executeTool(name, args) {
      return "工具执行结果";
    },
  };

  // 4. 在 Hermes 的每一轮循环中嵌入 V8
  async function hermesLoop(userInput: string) {
    agent.messages.push({ role: "user", content: userInput });

    // ★ V8 介入点 1: 在调 LLM 之前，注入 Skill
    const enhancedMessages = v8.beforeLlmCall(agent.messages);

    // Hermes 用自己的 LLM 调用
    const response = await agent.callLlm(enhancedMessages);

    // ★ V8 介入点 2: LLM 返回后，更新状态追踪
    v8.afterLlmCall(enhancedMessages, response);

    agent.messages.push({ role: "assistant", content: response });

    // 假设 Hermes 解析出需要执行工具
    const toolResult = await agent.executeTool("terminal", { command: "npm test" });

    // ★ V8 介入点 3: 工具执行结果喂给 V8，影响下一轮 Skill 匹配
    v8.feedContext(toolResult);

    return response;
  }

  // 模拟执行
  await hermesLoop("帮我修复这个 TypeScript 编译错误");
  console.log("当前状态:", v8.getState());
  console.log("活跃技能:", v8.getActiveSkills().map(s => s.meta.name));
}

// ===== 集成方式 2: 作为 Hermes 的 System Prompt 增强器 =====
function hermesSystemPromptEnhancer() {
  const v8 = createV8Middleware({ skillsPath: "./skills" });

  // 在 Hermes 构建 system prompt 时调用
  function enhanceSystemPrompt(basePrompt: string, currentContext: string): string {
    // 喂入当前上下文让 V8 分析
    v8.feedContext(currentContext);

    // 获取匹配的 Skills
    const skills = v8.getActiveSkills();
    if (skills.length === 0) return basePrompt;

    // 拼接到 system prompt 末尾
    let enhanced = basePrompt + "\n\n";
    enhanced += "### 当前场景适用的执行规范 ###\n";
    for (const skill of skills) {
      enhanced += `\n[${skill.meta.name}]\n${skill.content}\n`;
    }
    return enhanced;
  }

  return { enhanceSystemPrompt };
}

export { hermesIntegrationExample, hermesSystemPromptEnhancer };
