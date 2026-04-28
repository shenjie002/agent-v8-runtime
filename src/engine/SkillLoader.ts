/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
import * as fs from "fs";
import * as path from "path";
import { Skill, SkillMeta, ASTState } from "../types";
import { getLogger } from "../utils/Logger";

/**
 * JIT 技能装载器
 *
 * Skill 文件格式（Markdown + YAML frontmatter）：
 * ---
 * name: React 编译错误排查
 * triggers: [SyntaxError, Failed to compile, TypeError, compile error]
 * priority: 10
 * ---
 * # SOP 正文...
 */
export class SkillLoader {
  private skillsPath: string;
  private cache: Map<string, Skill> = new Map();
  private registry: SkillMeta[] = [];
  private indexed: boolean = false;
  private log = getLogger();

  constructor(skillsPath?: string) {
    this.skillsPath = skillsPath || path.join(process.cwd(), "skills");
  }

  /**
   * 索引所有 Skill 文件的元数据（启动时调用一次）
   */
  public indexSkills(): void {
    if (this.indexed) return;
    this.registry = [];

    if (!fs.existsSync(this.skillsPath)) {
      this.log.warn("JIT", `技能目录不存在: ${this.skillsPath}`);
      this.indexed = true;
      return;
    }

    const files = fs.readdirSync(this.skillsPath).filter((f) => f.endsWith(".md"));
    for (const file of files) {
      try {
        const content = fs.readFileSync(path.join(this.skillsPath, file), "utf-8");
        const meta = this.parseFrontmatter(file, content);
        if (meta) {
          this.registry.push(meta);
          this.log.debug("JIT", `已索引: ${meta.key} (triggers: ${meta.triggers.join(", ")})`);
        }
      } catch (e) {
        this.log.warn("JIT", `解析失败: ${file}`);
      }
    }

    // 按优先级排序
    this.registry.sort((a, b) => b.priority - a.priority);
    this.log.info("JIT", `技能索引完成，共 ${this.registry.length} 个技能`);
    this.indexed = true;
  }

  /**
   * 解析 YAML frontmatter
   * 简易解析，不依赖外部库
   */
  private parseFrontmatter(filename: string, content: string): SkillMeta | null {
    const key = filename.replace(/\.md$/, "");

    // 尝试解析 frontmatter
    const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
    if (fmMatch) {
      const yaml = fmMatch[1];
      const name = this.extractYamlValue(yaml, "name") || key;
      const triggersRaw = this.extractYamlArray(yaml, "triggers");
      const priority = parseInt(this.extractYamlValue(yaml, "priority") || "5", 10);

      return {
        key,
        name,
        description: name,
        triggers: triggersRaw.length > 0 ? triggersRaw : [key],
        priority,
      };
    }

    // 没有 frontmatter，用文件名作为 trigger
    return {
      key,
      name: key,
      description: key,
      triggers: [key],
      priority: 1,
    };
  }

  private extractYamlValue(yaml: string, field: string): string | null {
    const match = yaml.match(new RegExp(`^${field}:\\s*(.+)$`, "m"));
    return match ? match[1].trim() : null;
  }

  private extractYamlArray(yaml: string, field: string): string[] {
    const match = yaml.match(new RegExp(`^${field}:\\s*\\[(.+)\\]$`, "m"));
    if (match) {
      return match[1].split(",").map((s) => s.trim());
    }
    return [];
  }

  /**
   * 状态解析：基于 trigger 关键词匹配
   */
  public analyzeState(input: string): ASTState {
    this.indexSkills();

    const requiredSkillKeys: string[] = [];
    let intent: ASTState["intent"] = "coding";
    const inputLower = input.toLowerCase();

    // 遍历所有已注册的 Skill，检查 trigger 是否命中
    for (const meta of this.registry) {
      for (const trigger of meta.triggers) {
        if (inputLower.includes(trigger.toLowerCase())) {
          requiredSkillKeys.push(meta.key);
          break;
        }
      }
    }

    // 意图推断
    if (inputLower.includes("error") || inputLower.includes("failed") || inputLower.includes("exitcode: 1")) {
      intent = "debugging";
    } else if (inputLower.includes("设计") || inputLower.includes("架构") || inputLower.includes("design")) {
      intent = "architecting";
    } else if (inputLower.includes("review") || inputLower.includes("审查")) {
      intent = "reviewing";
    }

    return {
      intent,
      requiredSkillKeys: Array.from(new Set(requiredSkillKeys)), // 去重
      errorLog: intent === "debugging" ? input : undefined,
    };
  }

  /**
   * JIT 加载：按需从磁盘读取 Skill 文件（带缓存）
   */
  public loadSkills(skillKeys: string[]): Skill[] {
    const loaded: Skill[] = [];

    for (const key of skillKeys) {
      if (this.cache.has(key)) {
        this.log.debug("JIT", `缓存命中: ${key}`);
        loaded.push(this.cache.get(key)!);
        continue;
      }

      try {
        const filePath = path.join(this.skillsPath, `${key}.md`);
        if (fs.existsSync(filePath)) {
          const raw = fs.readFileSync(filePath, "utf-8");
          // 去掉 frontmatter，只保留正文
          const content = raw.replace(/^---\n[\s\S]*?\n---\n*/, "");
          const meta = this.registry.find((m) => m.key === key) || {
            key, name: key, description: key, triggers: [key], priority: 1,
          };
          const skill: Skill = { meta, content };
          this.cache.set(key, skill);
          loaded.push(skill);
          this.log.info("JIT", `✅ 挂载技能: ${meta.name}`);
        } else {
          this.log.warn("JIT", `技能文件不存在: ${key}.md`);
        }
      } catch (err) {
        this.log.error("JIT", `加载失败: ${key}`, err);
      }
    }

    return loaded;
  }

  public getRegistry(): SkillMeta[] {
    this.indexSkills();
    return [...this.registry];
  }

  public clearCache(): void {
    this.cache.clear();
    this.indexed = false;
    this.registry = [];
  }
}
