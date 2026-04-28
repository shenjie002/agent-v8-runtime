#!/usr/bin/env node
/**
 * @license PROPRIETARY
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime Pro.
 * Commercial use requires a separate license. See LICENSE for details.
 */

import * as readline from "readline";
import { V8Runtime } from "./engine/V8Runtime";
import { loadConfig } from "./utils/ConfigLoader";
import { getLogger } from "./utils/Logger";

function printHelp(): void {
  console.log(`
Agent V8 Runtime - 动态 Skill JIT 注入引擎

用法:
  agent-v8 run <task>          执行单次任务（闭环模式）
  agent-v8 chat                进入交互式对话模式
  agent-v8 skills              列出所有已注册的技能
  agent-v8 demo                运行内置 demo 场景
  agent-v8 --help              显示帮助

环境变量:
  OPENAI_API_KEY               OpenAI API Key
  OPENAI_BASE_URL              自定义 API 地址
  ANTHROPIC_API_KEY            Anthropic API Key
  AGENT_V8_PROVIDER            LLM 提供商 (mock/openai/anthropic)
  AGENT_V8_MODEL               模型名称
  AGENT_V8_LOG_LEVEL           日志级别 (debug/info/warn/error)
  AGENT_V8_MAX_RETRIES         最大重试次数

配置文件:
  agent-v8.config.json         项目根目录配置文件
`);
}

async function runTask(task: string): Promise<void> {
  const config = loadConfig();
  const log = getLogger(config.logLevel);
  const engine = new V8Runtime(config);

  // 注册事件监听
  engine.events.on("task:complete", (data) => {
    log.info("CLI", `任务完成，共 ${data.round} 轮`);
  });
  engine.events.on("task:failed", (data) => {
    log.error("CLI", `任务失败: ${data.error}`);
  });

  const result = await engine.run(task);
  process.exit(result.success ? 0 : 1);
}

async function chatMode(): Promise<void> {
  const config = loadConfig();
  const log = getLogger(config.logLevel);
  const engine = new V8Runtime(config);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  console.log("\n🚀 Agent V8 Runtime - 交互模式");
  console.log('输入任务描述开始执行，输入 "exit" 退出\n');

  const prompt = (): void => {
    rl.question("v8> ", async (input) => {
      const trimmed = input.trim();
      if (!trimmed || trimmed === "exit" || trimmed === "quit") {
        console.log("Bye!");
        rl.close();
        return;
      }

      engine.reset();
      await engine.run(trimmed);
      console.log("");
      prompt();
    });
  };

  prompt();
}

async function listSkills(): Promise<void> {
  const config = loadConfig();
  const { SkillLoader } = await import("./engine/SkillLoader");
  const loader = new SkillLoader(config.skillsPath);
  const registry = loader.getRegistry();

  if (registry.length === 0) {
    console.log("没有找到任何技能文件。");
    console.log(`技能目录: ${config.skillsPath || "skills/"}`);
    return;
  }

  console.log(`\n已注册技能 (${registry.length} 个):\n`);
  for (const meta of registry) {
    console.log(`  📦 ${meta.name} (${meta.key})`);
    console.log(`     触发词: ${meta.triggers.join(", ")}`);
    console.log(`     优先级: ${meta.priority}`);
    console.log("");
  }
}

async function runDemo(): Promise<void> {
  const config = loadConfig({ llm: { provider: "mock" } });
  getLogger(config.logLevel);
  const engine = new V8Runtime(config);

  await engine.run(
    "帮我创建一个 JS 项目，包含 math 工具模块（add/multiply/divide），写好测试并确保全部通过。"
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case "run":
      if (!args[1]) {
        console.error("请提供任务描述: agent-v8 run '你的任务'");
        process.exit(1);
      }
      await runTask(args.slice(1).join(" "));
      break;
    case "chat":
      await chatMode();
      break;
    case "skills":
      await listSkills();
      break;
    case "demo":
      await runDemo();
      break;
    case "--help":
    case "-h":
    case "help":
      printHelp();
      break;
    default:
      if (command) {
        // 没有子命令时，直接当作任务执行
        await runTask(args.join(" "));
      } else {
        printHelp();
      }
  }
}

main().catch((err) => {
  console.error("Fatal:", err.message);
  process.exit(1);
});
