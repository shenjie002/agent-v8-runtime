import { createAdapter } from "../index";
import { Message } from "../types";

/**
 * OpenClaw / TS Agent 集成示例
 *
 * 关键点：Agent V8 Runtime 不接管 OpenClaw 的 LLM 和工具执行，
 * 只在三个生命周期点接入：
 * 1. 调 LLM 前 enhanceMessages
 * 2. LLM 返回后 onLlmResponse
 * 3. 工具执行后 onToolResult
 */

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}

interface LlmResponse {
  content: string;
  toolCall?: ToolCall;
}

async function callOpenClawLlm(messages: Message[]): Promise<LlmResponse> {
  const last = messages[messages.length - 1]?.content ?? "";
  return {
    content: `OpenClaw LLM received: ${last}`,
    toolCall: last.includes("测试") || last.includes("test")
      ? { name: "terminal", args: { command: "npm test" } }
      : undefined,
  };
}

async function executeOpenClawTool(toolCall: ToolCall): Promise<string> {
  if (toolCall.name === "terminal") {
    return "AssertionError: expected 1 actual 2, test failed";
  }
  return `tool ${toolCall.name} executed`;
}

export async function runOpenClawStyleLoop(userInput: string): Promise<void> {
  const v8 = createAdapter({
    skillsPath: "./skills",
    maxContextMessages: 30,
    logLevel: "info",
  });

  const messages: Message[] = [
    { role: "system", content: "你是 OpenClaw Agent，负责调用 LLM 和工具。" },
    { role: "user", content: userInput },
  ];

  const enhancedMessages = v8.enhanceMessages(messages);
  const response = await callOpenClawLlm(enhancedMessages);
  v8.onLlmResponse(response.content);
  messages.push({ role: "assistant", content: response.content });

  if (response.toolCall) {
    const toolResult = await executeOpenClawTool(response.toolCall);
    v8.onToolResult(response.toolCall.name, toolResult);
    messages.push({ role: "assistant", content: `[tool:${response.toolCall.name}] ${toolResult}` });
  }

  console.log("current state:", v8.getCurrentState());
  console.log("active skills:", v8.getInjectedSkills().map((skill) => skill.meta.name));
}

if (require.main === module) {
  runOpenClawStyleLoop(process.argv.slice(2).join(" ") || "帮我修复测试失败").catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
