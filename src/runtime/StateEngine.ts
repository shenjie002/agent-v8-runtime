import { ASTState, FailureType, RuntimeIntent, RuntimePhase, SkillMeta } from "../types";

/**
 * 状态引擎：负责从上下文中识别当前阶段、失败类型、任务信号，再交给上层决定如何使用。
 */
export class StateEngine {
  public analyze(input: string, registry: SkillMeta[] = []): ASTState {
    const normalized = input.toLowerCase();
    const requiredSkillKeys = this.matchSkillKeys(normalized, registry);
    const taskSignals = this.collectTaskSignals(normalized);
    const failureType = this.detectFailureType(normalized);
    const { intent, phase } = this.detectIntentAndPhase(normalized, failureType);

    return {
      intent,
      phase,
      errorLog: intent === "debugging" ? input : undefined,
      failureType,
      taskSignals,
      confidence: this.estimateConfidence(intent, taskSignals, requiredSkillKeys, failureType),
      requiredSkillKeys,
    };
  }

  private matchSkillKeys(inputLower: string, registry: SkillMeta[]): string[] {
    const matched: string[] = [];

    for (const meta of registry) {
      for (const trigger of meta.triggers) {
        if (inputLower.includes(trigger.toLowerCase())) {
          matched.push(meta.key);
          break;
        }
      }
    }

    return Array.from(new Set(matched));
  }

  private collectTaskSignals(inputLower: string): string[] {
    const signalMap: Array<[string, string[]]> = [
      ["error", ["error", "failed", "failure", "exception", "syntaxerror", "typeerror", "报错", "失败"]],
      ["test", ["test", "tests", "jest", "vitest", "mocha", "npm test", "测试"]],
      ["design", ["design", "architecture", "架构", "设计"]],
      ["review", ["review", "审查", "评审"]],
      ["acceptance", ["acceptance", "验收", "验证", "verify"]],
      ["recovery", ["retry", "recover", "recovery", "重试", "恢复"]],
      ["done", ["done", "完成", "已完成", "all passed"]],
    ];

    return signalMap
      .filter(([, keywords]) => keywords.some((keyword) => inputLower.includes(keyword)))
      .map(([signal]) => signal);
  }

  private detectFailureType(inputLower: string): FailureType | undefined {
    const hasError = ["error", "failed", "failure", "exception", "报错", "失败", "exitcode: 1"].some((keyword) =>
      inputLower.includes(keyword)
    );

    if (!hasError) {
      return undefined;
    }

    if (["syntaxerror", "failed to compile", "compile error", "编译", "tsc", "eslint"].some((keyword) => inputLower.includes(keyword))) {
      return "compile";
    }

    if (["test failed", "tests failed", "npm test", "jest", "vitest", "测试失败", "assert"].some((keyword) => inputLower.includes(keyword))) {
      return "test";
    }

    if (["typeerror", "referenceerror", "runtime", "cannot read", "undefined"].some((keyword) => inputLower.includes(keyword))) {
      return "runtime";
    }

    return "unknown";
  }

  private detectIntentAndPhase(
    inputLower: string,
    failureType?: FailureType
  ): { intent: RuntimeIntent; phase: RuntimePhase } {
    if (["done", "已完成", "任务完成"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "done", phase: "done" };
    }

    if (["验收", "acceptance", "验证", "verify"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "accepting", phase: "accepting" };
    }

    if (["retry", "recover", "recovery", "重试", "恢复"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "debugging", phase: "recovering" };
    }

    if (failureType || ["error", "failed", "exception", "报错", "失败"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "debugging", phase: "debugging" };
    }

    if (["设计", "架构", "design", "architecture"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "architecting", phase: "architecting" };
    }

    if (["review", "审查", "评审"].some((keyword) => inputLower.includes(keyword))) {
      return { intent: "reviewing", phase: "reviewing" };
    }

    return { intent: "coding", phase: "coding" };
  }

  private estimateConfidence(
    intent: RuntimeIntent,
    taskSignals: string[],
    requiredSkillKeys: string[],
    failureType?: FailureType
  ): number {
    let confidence = 0.35;

    if (intent !== "coding") confidence += 0.2;
    if (taskSignals.length > 0) confidence += Math.min(0.2, taskSignals.length * 0.05);
    if (requiredSkillKeys.length > 0) confidence += Math.min(0.2, requiredSkillKeys.length * 0.05);
    if (failureType) confidence += 0.15;

    return Math.min(1, Number(confidence.toFixed(2)));
  }
}