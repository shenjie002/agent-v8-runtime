// ===== 对话消息 =====
export interface Message {
  role: "system" | "user" | "assistant";
  content: string;
}

// ===== 状态解析 =====
export type RuntimeIntent = "coding" | "debugging" | "architecting" | "reviewing" | "accepting" | "done";

export type RuntimePhase = "coding" | "debugging" | "architecting" | "reviewing" | "accepting" | "recovering" | "done";

export type FailureType = "compile" | "test" | "runtime" | "unknown";

export type SkillActivationStatus = "active" | "cooling" | "retired";

export interface ASTState {
  intent: RuntimeIntent;
  phase: RuntimePhase;
  errorLog?: string;
  failureType?: FailureType;
  taskSignals: string[];
  confidence: number;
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

export interface SkillActivation {
  key: string;
  priority: number;
  score: number;
  status: SkillActivationStatus;
  activations: number;
  successes: number;
  failures: number;
  lastActivatedAt?: string;
  lastOutcome?: "success" | "failure";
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
  maxHotMessages?: number;
  workDir?: string;
  logLevel?: "debug" | "info" | "warn" | "error";
  systemPrompt?: string;
}

export interface ContextSnapshot {
  hotMessages: Message[];
  summary?: string;
  coldMessagesCount: number;
  totalMessages: number;
}

export interface ContextManagerConfig {
  maxHotMessages?: number;
}

export interface AcceptanceResult {
  done: boolean;
  passed: boolean;
  reasons: string[];
}

// ===== 引擎事件 =====
export type EngineEvent =
  | "task:start"
  | "round:start"
  | "round:end"
  | "skill:loaded"
  | "skill:activated"
  | "action:before"
  | "action:after"
  | "gc:run"
  | "context:compacted"
  | "acceptance:checked"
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
  acceptance?: AcceptanceResult;
  summary?: string;
  error?: string;
}

export interface ActionResult {
  action: Action;
  result: string;
  success: boolean;
}
