/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
import * as fs from "fs";
import * as path from "path";
import { RuntimeConfig, LlmConfig } from "../types";

const DEFAULT_CONFIG: RuntimeConfig = {
  llm: { provider: "mock" },
  maxContextRounds: 10,
  maxRetries: 10,
  logLevel: "info",
};

/**
 * 配置加载器
 * 优先级：CLI 参数 > 环境变量 > 配置文件 > 默认值
 */
export function loadConfig(overrides?: Partial<RuntimeConfig>): RuntimeConfig {
  let fileConfig: Partial<RuntimeConfig> = {};

  // 1. 尝试读取配置文件
  const configPaths = [
    path.join(process.cwd(), "agent-v8.config.json"),
    path.join(process.cwd(), ".agent-v8rc.json"),
  ];
  for (const p of configPaths) {
    if (fs.existsSync(p)) {
      try {
        fileConfig = JSON.parse(fs.readFileSync(p, "utf-8"));
        break;
      } catch { /* ignore bad config */ }
    }
  }

  // 2. 环境变量
  const envConfig: Partial<RuntimeConfig> = {};
  const envLlm: Partial<LlmConfig> = {};

  if (process.env.AGENT_V8_PROVIDER) {
    envLlm.provider = process.env.AGENT_V8_PROVIDER as LlmConfig["provider"];
  }
  if (process.env.AGENT_V8_MODEL) {
    envLlm.model = process.env.AGENT_V8_MODEL;
  }
  if (process.env.OPENAI_API_KEY) {
    envLlm.apiKey = process.env.OPENAI_API_KEY;
  }
  if (process.env.OPENAI_BASE_URL) {
    envLlm.baseUrl = process.env.OPENAI_BASE_URL;
  }
  if (Object.keys(envLlm).length > 0) {
    envConfig.llm = { ...DEFAULT_CONFIG.llm, ...envLlm };
  }
  if (process.env.AGENT_V8_LOG_LEVEL) {
    envConfig.logLevel = process.env.AGENT_V8_LOG_LEVEL as RuntimeConfig["logLevel"];
  }
  if (process.env.AGENT_V8_MAX_RETRIES) {
    envConfig.maxRetries = parseInt(process.env.AGENT_V8_MAX_RETRIES, 10);
  }

  // 3. 合并：默认 < 文件 < 环境变量 < CLI 参数
  const merged: RuntimeConfig = {
    ...DEFAULT_CONFIG,
    ...fileConfig,
    ...envConfig,
    ...overrides,
    llm: {
      ...DEFAULT_CONFIG.llm,
      ...(fileConfig.llm || {}),
      ...(envConfig.llm || {}),
      ...(overrides?.llm || {}),
    },
  };

  // workDir 默认 cwd
  if (!merged.workDir) {
    merged.workDir = process.cwd();
  }

  return merged;
}
