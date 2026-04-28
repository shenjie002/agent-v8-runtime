/**
 * @license PROPRIETARY
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime Pro.
 * Commercial use requires a separate license. See LICENSE for details.
 */
import { Message, LlmConfig, LlmResponse } from "../types";
import { getLogger } from "../utils/Logger";

const RESPONSE_SCHEMA = `You MUST respond with valid JSON matching this schema:
{
  "thinking": "your reasoning about what to do next",
  "actions": [
    { "type": "shell", "command": "...", "message": "..." },
    { "type": "writeFile", "filePath": "...", "fileContent": "...", "message": "..." },
    { "type": "readFile", "filePath": "...", "message": "..." },
    { "type": "done", "message": "..." }
  ],
  "done": false
}
Set done=true ONLY when the task is fully complete and verified.`;

export class LlmAdapter {
  private config: LlmConfig;
  private mockStep: number = 0;
  private log = getLogger();

  constructor(config: LlmConfig) {
    this.config = config;
  }

  public async call(messages: Message[]): Promise<LlmResponse> {
    switch (this.config.provider) {
      case "mock":
        return this.mockCall(messages);
      case "openai":
        return this.openaiCall(messages);
      case "anthropic":
        return this.anthropicCall(messages);
      default:
        throw new Error(`Unknown provider: ${this.config.provider}`);
    }
  }

  public getResponseSchema(): string {
    return RESPONSE_SCHEMA;
  }

  // ===== OpenAI =====
  private async openaiCall(messages: Message[]): Promise<LlmResponse> {
    const apiKey = this.config.apiKey;
    if (!apiKey) throw new Error("OpenAI API key not configured. Set OPENAI_API_KEY env var.");

    const baseUrl = this.config.baseUrl || "https://api.openai.com/v1";
    const model = this.config.model || "gpt-4o-mini";

    const body = {
      model,
      messages: messages.map((m) => ({ role: m.role, content: m.content })),
      temperature: this.config.temperature ?? 0.2,
      max_tokens: this.config.maxTokens ?? 4096,
      response_format: { type: "json_object" as const },
    };

    this.log.debug("LLM", `调用 OpenAI: ${model}, ${messages.length} 条消息`);

    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`OpenAI API error ${resp.status}: ${errText}`);
    }

    const data = await resp.json() as any;
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("OpenAI returned empty response");

    this.log.debug("LLM", `Token usage: ${JSON.stringify(data.usage)}`);

    return this.parseResponse(content);
  }

  // ===== Anthropic =====
  private async anthropicCall(messages: Message[]): Promise<LlmResponse> {
    const apiKey = this.config.apiKey || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new Error("Anthropic API key not configured. Set ANTHROPIC_API_KEY env var.");

    const model = this.config.model || "claude-sonnet-4-20250514";

    // Anthropic 格式：system 单独提取，其余为 messages
    const systemMsg = messages.find((m) => m.role === "system");
    const chatMsgs = messages.filter((m) => m.role !== "system");

    const body: any = {
      model,
      max_tokens: this.config.maxTokens ?? 4096,
      messages: chatMsgs.map((m) => ({ role: m.role, content: m.content })),
    };
    if (systemMsg) {
      body.system = systemMsg.content;
    }

    this.log.debug("LLM", `调用 Anthropic: ${model}, ${chatMsgs.length} 条消息`);

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    if (!resp.ok) {
      const errText = await resp.text();
      throw new Error(`Anthropic API error ${resp.status}: ${errText}`);
    }

    const data = await resp.json() as any;
    const content = data.content?.[0]?.text;
    if (!content) throw new Error("Anthropic returned empty response");

    return this.parseResponse(content);
  }

  // ===== 响应解析 =====
  private parseResponse(raw: string): LlmResponse {
    // 尝试从 markdown code block 中提取 JSON
    const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
    const jsonStr = jsonMatch ? jsonMatch[1].trim() : raw.trim();

    try {
      const parsed = JSON.parse(jsonStr);
      return {
        thinking: parsed.thinking || "",
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        done: !!parsed.done,
      };
    } catch (e) {
      this.log.warn("LLM", `JSON 解析失败，尝试容错处理: ${(e as Error).message}`);
      // 容错：把整个响应当作 "done" 消息
      return {
        thinking: "LLM 返回了非结构化响应",
        actions: [{ type: "done", message: raw.slice(0, 500) }],
        done: true,
      };
    }
  }

  // ===== Mock =====
  private async mockCall(messages: Message[]): Promise<LlmResponse> {
    await new Promise((r) => setTimeout(r, 200));
    const lastMsg = messages[messages.length - 1].content;
    this.mockStep++;

    switch (this.mockStep) {
      case 1:
        return {
          thinking: "先创建项目目录结构，初始化基础环境。",
          actions: [
            { type: "shell", command: "mkdir -p sandbox_project/src sandbox_project/test", message: "创建目录结构" },
            {
              type: "writeFile",
              filePath: "sandbox_project/package.json",
              fileContent: JSON.stringify({ name: "v8-demo", version: "1.0.0", scripts: { test: "node test/math.test.js" } }, null, 2),
              message: "初始化 package.json",
            },
          ],
          done: false,
        };

      case 2:
        return {
          thinking: "项目结构就绪，开始写核心业务逻辑。",
          actions: [
            {
              type: "writeFile",
              filePath: "sandbox_project/src/math.js",
              fileContent: [
                "function add(a, b) { return a + b; }",
                "function multiply(a, b) { return a * b; }",
                "function divide(a, b) {",
                "  if (b === 0) throw new Error('Division by zero');",
                "  return a / b;",
                "}",
                "module.exports = { add, multiply, divide };",
              ].join("\n") + "\n",
              message: "写入 math.js 业务模块",
            },
          ],
          done: false,
        };

      case 3:
        return {
          thinking: "业务代码就绪，写测试来验证。故意写错一个断言。",
          actions: [
            {
              type: "writeFile",
              filePath: "sandbox_project/test/math.test.js",
              fileContent: [
                'const { add, multiply, divide } = require("../src/math");',
                "let passed = 0, failed = 0;",
                "function assert(name, actual, expected) {",
                "  if (actual === expected) { passed++; console.log(`  ✅ ${name}`); }",
                "  else { failed++; console.log(`  ❌ ${name}: expected ${expected}, got ${actual}`); }",
                "}",
                'console.log("Running tests...");',
                'assert("add(1,2)=3", add(1,2), 3);',
                'assert("multiply(3,4)=12", multiply(3,4), 12);',
                'assert("divide(10,2)=5", divide(10,2), 6);',
                "console.log(`\\nResult: ${passed} passed, ${failed} failed`);",
                "if (failed > 0) { process.exit(1); }",
              ].join("\n") + "\n",
              message: "写入测试（包含错误断言）",
            },
            { type: "shell", command: "cd sandbox_project && node test/math.test.js", message: "运行测试" },
          ],
          done: false,
        };

      case 4:
        return {
          thinking: "测试失败：divide(10,2) 期望值写错了。修复断言并补充边界测试。",
          actions: [
            {
              type: "writeFile",
              filePath: "sandbox_project/test/math.test.js",
              fileContent: [
                'const { add, multiply, divide } = require("../src/math");',
                "let passed = 0, failed = 0;",
                "function assert(name, actual, expected) {",
                "  if (actual === expected) { passed++; console.log(`  ✅ ${name}`); }",
                "  else { failed++; console.log(`  ❌ ${name}: expected ${expected}, got ${actual}`); }",
                "}",
                'console.log("Running tests...");',
                'assert("add(1,2)=3", add(1,2), 3);',
                'assert("add(-1,1)=0", add(-1,1), 0);',
                'assert("multiply(3,4)=12", multiply(3,4), 12);',
                'assert("multiply(0,5)=0", multiply(0,5), 0);',
                'assert("divide(10,2)=5", divide(10,2), 5);',
                "try { divide(1, 0); failed++; console.log('  ❌ divide by zero should throw'); }",
                "catch(e) { passed++; console.log('  ✅ divide by zero throws'); }",
                "console.log(`\\nResult: ${passed} passed, ${failed} failed`);",
                "if (failed > 0) { process.exit(1); }",
                'console.log("All tests passed!");',
              ].join("\n") + "\n",
              message: "修复断言 + 补充边界测试",
            },
            { type: "shell", command: "cd sandbox_project && node test/math.test.js", message: "重新运行测试" },
          ],
          done: false,
        };

      default:
        return {
          thinking: "所有测试通过，任务完成。",
          actions: [
            { type: "shell", command: "find sandbox_project -type f | sort", message: "展示项目结构" },
            { type: "done", message: "项目搭建完成：业务代码 + 测试全部通过 ✅" },
          ],
          done: true,
        };
    }
  }
}
