import { AcceptanceResult, ActionResult, ASTState, LlmResponse } from "../types";

/**
 * AcceptanceEngine：统一决定任务是否真正完成，而不是只看 LLM 自报 done。
 */
export class AcceptanceEngine {
  public evaluate(state: ASTState, response: LlmResponse, results: ActionResult[]): AcceptanceResult {
    const reasons: string[] = [];
    const failedResults = results.filter((result) => !result.success);

    if (failedResults.length > 0) {
      reasons.push(`存在 ${failedResults.length} 个失败动作，禁止完成。`);
      return { done: false, passed: false, reasons };
    }

    if (state.failureType === "test" && !this.hasPassingTestSignal(results)) {
      reasons.push("测试验收未通过，仍缺少明确的通过信号。");
      return { done: false, passed: false, reasons };
    }

    if (state.failureType === "compile" && !this.hasCompileRecoverySignal(results)) {
      reasons.push("编译验收未通过，未看到明确的恢复或成功输出。");
      return { done: false, passed: false, reasons };
    }

    if (!response.done) {
      reasons.push("当前轮验证通过，但模型尚未声明完成，继续下一轮。");
      return { done: false, passed: true, reasons };
    }

    reasons.push("验收通过，可以结束任务。");
    return { done: true, passed: true, reasons };
  }

  private hasPassingTestSignal(results: ActionResult[]): boolean {
    return results.some((result) => /all tests passed|0 failed|passed, 0 failed/i.test(result.result));
  }

  private hasCompileRecoverySignal(results: ActionResult[]): boolean {
    return results.some((result) => result.success && !/failed to compile|syntaxerror|compile error/i.test(result.result));
  }
}
