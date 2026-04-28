// ===== 对话消息 =====
export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

// ===== 状态解析 =====
export interface ASTState {
  intent: "coding" | "debugging" | "architecting" | "reviewing" | "done";
  errorLog?: string;
  requiredSkillKeys: string[];
}

// ===== 技能 =====
export interface SkillMeta {
  key: string;
  name: string;
  description: string;
  triggers: string[];       // 触发关键词
  priority: number;         // 优先级，越高越先匹配
}

export interface Skill {
  meta: SkillMeta;
  content: string;          // SOP 正文
}

// ===== LLM 动作 =====
export type ActionType = "shell" | "writeFile" | "readFile" | "done";

export interface Action {
  type: ActionType;
  command?: string;
  filePath?: string;
  fileContent?: string;
  message?: string;
}

export interface LlmResponse {
  thinking: string;
  actions: Action[];
  done: boolean;
}

// ===== LLM 配置 =====
export interface LlmConfig {
  provider: "mock" | "openai" | "anthropic";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
  temperature?: number;
  maxTokens?: number;
}

// ===== 引擎配置 =====
export interface RuntimeConfig {
  llm: LlmConfig;
  skillsPath?: string;
  maxContextRounds: number;
  maxRetries: number;
  workDir?: string;
  logLevel?: "debug" | "info" | "warn" | "error";
  systemPrompt?: string;
}

// ===== 引擎事件 =====
export type EngineEvent =
  | "task:start"
  | "round:start"
  | "round:end"
  | "skill:loaded"
  | "action:before"
  | "action:after"
  | "gc:run"
  | "task:complete"
  | "task:failed";

export interface EngineEventData {
  round?: number;
  retries?: number;
  state?: ASTState;
  action?: Action;
  result?: ActionResult;
  skills?: Skill[];
  response?: LlmResponse;
  error?: string;
}

export interface ActionResult {
  action: Action;
  result: string;
  success: boolean;
}
