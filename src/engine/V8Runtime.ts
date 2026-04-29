import { ASTState, Skill, RuntimeConfig, LlmResponse, Action, ActionResult, AcceptanceResult } from "../types";
import { SkillLoader } from "./SkillLoader";
import { LlmAdapter } from "./LlmAdapter";
import { FileExecutor } from "../tools/FileExecutor";
import { EventBus } from "./EventBus";
import { StateEngine } from "../runtime/StateEngine";
import { SkillRuntime } from "../runtime/SkillRuntime";
import { ContextManager } from "../runtime/ContextManager";
import { AcceptanceEngine } from "../runtime/AcceptanceEngine";
import { getLogger } from "../utils/Logger";

/**
 * Agent V8 Runtime 核心引擎
 *
 * 闭环 Event Loop：
 *   输入 → 状态解析 → JIT Skill 注入 → LLM 推理 → 执行动作
 *   → 结果回流 → 验收 → 继续/完成
 */
export class V8Runtime {
  private skillLoader: SkillLoader;
  private skillRuntime: SkillRuntime;
  private contextManager: ContextManager;
  private acceptanceEngine: AcceptanceEngine;
  private llm: LlmAdapter;
  private executor: FileExecutor;
  private stateEngine: StateEngine;
  private config: RuntimeConfig;
  private roundCount: number = 0;
  public events: EventBus;
  private log = getLogger();

  constructor(config: RuntimeConfig) {
    this.config = config;
    this.events = new EventBus();
    this.skillLoader = new SkillLoader(config.skillsPath);
    this.skillRuntime = new SkillRuntime(this.skillLoader);
    this.contextManager = new ContextManager({ maxHotMessages: config.maxHotMessages || config.maxContextRounds * 2 });
    this.acceptanceEngine = new AcceptanceEngine();
    this.llm = new LlmAdapter(config.llm);
    this.executor = new FileExecutor(config.workDir);
    this.stateEngine = new StateEngine();
    if (config.logLevel) {
      this.log.setLevel(config.logLevel);
    }
  }

  /**
   * 闭环执行入口
   */
  public async run(userInput: string): Promise<{ success: boolean; rounds: number; lastResponse?: LlmResponse }> {
    this.log.info("Engine", `${"#".repeat(60)}`);
    this.log.info("Engine", `任务开始: ${userInput.slice(0, 80)}`);
    this.log.info("Engine", `${"#".repeat(60)}`);

    this.events.emit("task:start", {});

    const systemPrompt = this.config.systemPrompt || this.buildSystemPrompt();
    this.contextManager.addMessage({ role: "system", content: systemPrompt });

    let currentInput = userInput;
    let retries = 0;
    let lastResponse: LlmResponse | undefined;

    while (retries < this.config.maxRetries) {
      this.roundCount++;
      retries++;

      this.log.info("Engine", `${"─".repeat(60)}`);
      this.log.info("Engine", `Round #${this.roundCount} (${retries}/${this.config.maxRetries})`);
      this.events.emit("round:start", { round: this.roundCount, retries });

      const state = this.stateEngine.analyze(currentInput, this.skillLoader.getRegistry());
      this.log.info("Parser", `意图: ${state.intent}`);

      const skills = this.skillRuntime.activateForState(state);
      if (skills.length > 0) {
        this.events.emit("skill:loaded", { skills, state });
        this.events.emit("skill:activated", { skills, state });
      }

      if (this.contextManager.shouldCompact()) {
        this.runContextGC();
      }

      const prompt = this.buildPrompt(currentInput, state, skills);
      this.contextManager.addMessage({ role: "user", content: prompt });
      const llmMessages = this.contextManager.buildMessages();

      this.log.info("LLM", `上下文 ${llmMessages.length} 条, ${skills.length} 个技能`);

      try {
        lastResponse = await this.llm.call(llmMessages);
      } catch (err) {
        this.log.error("LLM", `调用失败: ${(err as Error).message}`);
        this.events.emit("task:failed", { error: (err as Error).message });
        return { success: false, rounds: this.roundCount };
      }

      this.log.info("LLM", `思考: ${lastResponse.thinking}`);
      this.contextManager.addMessage({ role: "assistant", content: JSON.stringify(lastResponse) });

      const results = this.executeActions(lastResponse.actions);
      this.events.emit("round:end", { round: this.roundCount, response: lastResponse });

      const acceptance = this.acceptanceEngine.evaluate(state, lastResponse, results);
      this.events.emit("acceptance:checked", { round: this.roundCount, acceptance });
      for (const key of state.requiredSkillKeys) {
        this.skillRuntime.recordFeedback(key, acceptance.passed);
      }

      if (acceptance.done) {
        this.log.info("Engine", `${"=".repeat(60)}`);
        this.log.info("Engine", `✅ 任务完成！共 ${this.roundCount} 轮`);
        this.log.info("Engine", `${"=".repeat(60)}`);
        this.events.emit("task:complete", { round: this.roundCount, acceptance });
        return { success: true, rounds: this.roundCount, lastResponse };
      }

      currentInput = this.formatExecResults(results, acceptance);
      this.log.debug("Engine", `结果回流，进入下一轮`);
    }

    this.log.warn("Engine", `达到最大重试次数 (${this.config.maxRetries})，任务中止`);
    this.events.emit("task:failed", { error: "max retries exceeded" });
    return { success: false, rounds: this.roundCount, lastResponse };
  }

  private buildSystemPrompt(): string {
    return [
      "你是运行在 Agent V8 Runtime 中的开发 Agent。",
      this.llm.getResponseSchema(),
      "执行策略：",
      "1. 先理解任务，拆分为可执行的步骤",
      "2. 每轮执行 1-3 个动作，不要一次做太多",
      "3. 执行后检查结果，如果失败则分析原因并修复",
      "4. 只有通过验收后，才能设置 done=true",
    ].join("\n");
  }

  private executeActions(actions: Action[]): ActionResult[] {
    const results: ActionResult[] = [];

    for (const action of actions) {
      this.events.emit("action:before", { action });

      let result: ActionResult;

      switch (action.type) {
        case "shell": {
          this.log.info("Exec", `🖥️  ${action.command}`);
          const { stdout, exitCode } = this.executor.exec(action.command!);
          const success = exitCode === 0;
          this.log.info("Exec", `${success ? "✅" : "❌"} exitCode: ${exitCode}`);
          if (stdout.trim()) {
            this.log.info("Exec", `stdout: ${stdout.trim().slice(0, 300)}`);
          }
          result = {
            action,
            result: `command: ${action.command}\nexitCode: ${exitCode}\nstdout: ${stdout}`,
            success,
          };
          break;
        }
        case "writeFile": {
          this.log.info("Exec", `📝 写入 ${action.filePath}`);
          this.executor.writeFile(action.filePath!, action.fileContent!);
          result = { action, result: `wrote: ${action.filePath}`, success: true };
          break;
        }
        case "readFile": {
          this.log.info("Exec", `📖 读取 ${action.filePath}`);
          const content = this.executor.readFile(action.filePath!);
          result = {
            action,
            result: content ? `content of ${action.filePath}:\n${content}` : `file not found: ${action.filePath}`,
            success: content !== null,
          };
          break;
        }
        case "done": {
          this.log.info("Exec", `🏁 ${action.message || "完成"}`);
          result = { action, result: action.message || "done", success: true };
          break;
        }
        default: {
          result = { action, result: `unknown action type: ${action.type}`, success: false };
        }
      }

      this.events.emit("action:after", { action, result });
      results.push(result);
    }

    return results;
  }

  private formatExecResults(results: ActionResult[], acceptance: AcceptanceResult): string {
    const lines = ["[执行结果反馈]"];
    for (const r of results) {
      lines.push(`- [${r.success ? "SUCCESS" : "FAILED"}] ${r.action.type}: ${r.result}`);
    }
    lines.push(`[验收结果] ${acceptance.passed ? "PASSED" : "FAILED"}`);
    for (const reason of acceptance.reasons) {
      lines.push(`- ${reason}`);
    }
    return lines.join("\n");
  }

  private buildPrompt(input: string, state: ASTState, skills: Skill[]): string {
    let prompt = "";

    if (skills.length > 0) {
      prompt += `### [Runtime JIT] 当前注入的执行规范 ###\n`;
      for (const skill of skills) {
        prompt += `\n--- ${skill.meta.name} ---\n${skill.content}\n`;
      }
      prompt += `\n### [End JIT] ###\n\n`;
    }

    prompt += `[执行状态: ${state.intent}/${state.phase}]\n`;
    if (state.errorLog) {
      prompt += `[错误日志]\n${state.errorLog}\n\n`;
    }
    if (state.failureType) {
      prompt += `[失败类型]\n${state.failureType}\n\n`;
    }
    if (state.taskSignals.length > 0) {
      prompt += `[任务信号]\n${state.taskSignals.join(", ")}\n\n`;
    }
    prompt += `[任务/反馈]\n${input}`;
    return prompt;
  }

  private runContextGC(): void {
    this.log.info("GC", `压缩上下文... (${this.contextManager.getTotalMessages()} 条)`);
    this.events.emit("gc:run", {});
    const snapshot = this.contextManager.compact();
    this.events.emit("context:compacted", { round: this.roundCount, summary: snapshot.summary });
    this.log.info("GC", `完成，剩余 ${snapshot.hotMessages.length} 条热上下文`);
  }

  public getContextLength(): number {
    return this.contextManager.getTotalMessages();
  }

  public reset(): void {
    this.contextManager.reset();
    this.roundCount = 0;
    this.skillRuntime.reset();
    this.skillLoader.clearCache();
  }
}
