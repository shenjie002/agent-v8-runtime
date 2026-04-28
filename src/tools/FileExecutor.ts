import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";

/**
 * 执行沙箱
 * 负责实际的文件读写和 Shell 命令执行
 * 执行结果会回流到引擎，触发下一轮 Event Loop
 */
export class FileExecutor {
  private workDir: string;

  constructor(workDir?: string) {
    this.workDir = workDir || process.cwd();
  }

  /** 执行 Shell 命令，返回 stdout */
  public exec(command: string): { stdout: string; exitCode: number } {
    console.log(`[Sandbox] 执行: ${command}`);
    try {
      const stdout = execSync(command, {
        cwd: this.workDir,
        encoding: "utf-8",
        timeout: 30000,
      });
      return { stdout, exitCode: 0 };
    } catch (err: any) {
      return {
        stdout: err.stdout || err.message,
        exitCode: err.status || 1,
      };
    }
  }

  /** 写文件 */
  public writeFile(filePath: string, content: string): void {
    const fullPath = path.resolve(this.workDir, filePath);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(fullPath, content, "utf-8");
    console.log(`[Sandbox] 写入文件: ${fullPath}`);
  }

  /** 读文件 */
  public readFile(filePath: string): string | null {
    const fullPath = path.resolve(this.workDir, filePath);
    if (!fs.existsSync(fullPath)) {
      console.warn(`[Sandbox] 文件不存在: ${fullPath}`);
      return null;
    }
    return fs.readFileSync(fullPath, "utf-8");
  }
}
