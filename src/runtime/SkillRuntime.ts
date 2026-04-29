import { ASTState, Skill, SkillActivation } from "../types";
import { SkillLoader } from "../engine/SkillLoader";

/**
 * SkillRuntime：负责技能选择、激活、反馈和简单生命周期管理。
 */
export class SkillRuntime {
  private loader: SkillLoader;
  private activeSkills: Skill[] = [];
  private activations: Map<string, SkillActivation> = new Map();

  constructor(loader: SkillLoader) {
    this.loader = loader;
  }

  public activateForState(state: ASTState): Skill[] {
    const loaded = this.loader.loadSkills(state.requiredSkillKeys);
    const sorted = [...loaded].sort((a, b) => {
      const scoreDiff = this.getScore(b.meta.key) - this.getScore(a.meta.key);
      if (scoreDiff !== 0) return scoreDiff;
      return b.meta.priority - a.meta.priority;
    });

    this.activeSkills = sorted;

    for (const skill of sorted) {
      const existing = this.activations.get(skill.meta.key);
      const next: SkillActivation = existing
        ? {
            ...existing,
            priority: skill.meta.priority,
            status: "active",
            activations: existing.activations + 1,
            lastActivatedAt: new Date().toISOString(),
          }
        : {
            key: skill.meta.key,
            priority: skill.meta.priority,
            score: 1,
            status: "active",
            activations: 1,
            successes: 0,
            failures: 0,
            lastActivatedAt: new Date().toISOString(),
          };
      this.activations.set(skill.meta.key, next);
    }

    return this.getActiveSkills();
  }

  public recordFeedback(key: string, success: boolean): void {
    const existing = this.activations.get(key);
    if (!existing) return;

    const successes = existing.successes + (success ? 1 : 0);
    const failures = existing.failures + (success ? 0 : 1);
    const score = Math.max(0.2, Math.min(1.5, Number((1 + successes * 0.08 - failures * 0.12).toFixed(2))));
    const status = score <= 0.4 ? "cooling" : "active";

    this.activations.set(key, {
      ...existing,
      successes,
      failures,
      score,
      status,
      lastOutcome: success ? "success" : "failure",
    });
  }

  public getActivation(key: string): SkillActivation | undefined {
    const activation = this.activations.get(key);
    return activation ? { ...activation } : undefined;
  }

  public getActiveSkills(): Skill[] {
    return [...this.activeSkills];
  }

  public reset(): void {
    this.activeSkills = [];
    this.activations.clear();
  }

  private getScore(key: string): number {
    return this.activations.get(key)?.score ?? 1;
  }
}
