import { describe, it } from "node:test";
import * as assert from "node:assert";
import { SkillLoader } from "../engine/SkillLoader";
import * as path from "path";

const SKILLS_PATH = path.join(__dirname, "../../skills");

describe("SkillLoader", () => {
  it("should index skills from disk", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const registry = loader.getRegistry();
    assert.ok(registry.length >= 3, `Expected at least 3 skills, got ${registry.length}`);
  });

  it("should parse YAML frontmatter correctly", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const registry = loader.getRegistry();
    const reactSkill = registry.find((s) => s.key === "react_compile_error");
    assert.ok(reactSkill, "react_compile_error skill should exist");
    assert.strictEqual(reactSkill!.name, "React/JS 编译错误排查");
    assert.ok(reactSkill!.triggers.includes("SyntaxError"));
    assert.strictEqual(reactSkill!.priority, 10);
  });

  it("should analyze state and match skills by triggers", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = loader.analyzeState("Error: SyntaxError at line 42");
    assert.strictEqual(state.intent, "debugging");
    assert.ok(state.requiredSkillKeys.includes("react_compile_error"));
  });

  it("should match git skill on commit keyword", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = loader.analyzeState("帮我 commit 这次改动");
    assert.ok(state.requiredSkillKeys.includes("git_commit_norm"));
  });

  it("should match architecture skill on design keyword", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = loader.analyzeState("我需要设计一个微服务架构");
    assert.strictEqual(state.intent, "architecting");
    assert.ok(state.requiredSkillKeys.includes("architecture_design"));
  });

  it("should load skill content without frontmatter", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const skills = loader.loadSkills(["react_compile_error"]);
    assert.strictEqual(skills.length, 1);
    assert.ok(!skills[0].content.includes("---"), "Content should not contain frontmatter");
    assert.ok(skills[0].content.includes("排查步骤"), "Content should contain SOP body");
  });

  it("should use warm cache on second load", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    loader.loadSkills(["react_compile_error"]);
    // Second load should hit cache (no error)
    const skills = loader.loadSkills(["react_compile_error"]);
    assert.strictEqual(skills.length, 1);
  });

  it("should return empty for non-existent skill", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const skills = loader.loadSkills(["non_existent_skill"]);
    assert.strictEqual(skills.length, 0);
  });

  it("should detect test failure triggers", () => {
    const loader = new SkillLoader(SKILLS_PATH);
    const state = loader.analyzeState("3 tests FAILED, 2 passed");
    assert.ok(state.requiredSkillKeys.includes("test_failure_debug"));
  });
});
