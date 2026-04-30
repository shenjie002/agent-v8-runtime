import * as http from "node:http";
import { createAdapter, AgentFrameworkAdapter } from "../integrations/adapter";
import { Message } from "../types";

export interface SidecarConfig {
  skillsPath?: string;
  maxContextMessages?: number;
  logLevel?: "debug" | "info" | "warn" | "error";
}

export interface SidecarResponse {
  status: number;
  body: any;
}

export interface SidecarApp {
  handle(method: string, pathname: string, body?: any): Promise<SidecarResponse>;
  listen(port?: number, host?: string): http.Server;
}

const DEFAULT_SESSION_ID = "default";

export function normalizeMessages(input: unknown): Message[] {
  if (!Array.isArray(input)) return [];

  const messages: Message[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { role?: unknown; content?: unknown };
    const content = String(raw.content ?? "");
    if (raw.role === "system" || raw.role === "user" || raw.role === "assistant") {
      messages.push({ role: raw.role, content });
      continue;
    }
    messages.push({ role: "assistant", content: `[${String(raw.role ?? "unknown")}] ${content}` });
  }
  return messages;
}

export function createSidecarApp(config: SidecarConfig = {}): SidecarApp {
  const sessions = new Map<string, AgentFrameworkAdapter>();

  function getAdapter(sessionId?: unknown): AgentFrameworkAdapter {
    const key = typeof sessionId === "string" && sessionId.trim() ? sessionId : DEFAULT_SESSION_ID;
    let adapter = sessions.get(key);
    if (!adapter) {
      adapter = createAdapter(config);
      sessions.set(key, adapter);
    }
    return adapter;
  }

  async function handle(method: string, pathname: string, body: any = {}): Promise<SidecarResponse> {
    const normalizedMethod = method.toUpperCase();

    if (normalizedMethod === "GET" && pathname === "/health") {
      return { status: 200, body: { ok: true, service: "agent-v8-runtime-sidecar" } };
    }

    if (normalizedMethod === "POST" && pathname === "/before-llm") {
      const adapter = getAdapter(body.sessionId);
      const messages = adapter.enhanceMessages(normalizeMessages(body.messages));
      return {
        status: 200,
        body: {
          ok: true,
          messages,
          state: adapter.getCurrentState(),
          skills: adapter.getInjectedSkills().map((skill) => skill.meta.name),
        },
      };
    }

    if (normalizedMethod === "POST" && pathname === "/after-llm") {
      const adapter = getAdapter(body.sessionId);
      adapter.onLlmResponse(String(body.response ?? ""));
      return { status: 200, body: { ok: true } };
    }

    if (normalizedMethod === "POST" && pathname === "/tool-result") {
      const adapter = getAdapter(body.sessionId);
      adapter.onToolResult(String(body.toolName ?? "tool"), String(body.result ?? ""));
      return {
        status: 200,
        body: {
          ok: true,
          state: adapter.getCurrentState(),
          skills: adapter.getInjectedSkills().map((skill) => skill.meta.name),
        },
      };
    }

    return { status: 404, body: { ok: false, error: `No route for ${normalizedMethod} ${pathname}` } };
  }

  function listen(port = Number(process.env.AGENT_V8_SIDECAR_PORT || 8787), host = process.env.AGENT_V8_SIDECAR_HOST || "127.0.0.1"): http.Server {
    const server = http.createServer(async (req, res) => {
      try {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const rawBody = Buffer.concat(chunks).toString("utf8");
        const parsedBody = rawBody ? JSON.parse(rawBody) : {};
        const url = new URL(req.url || "/", `http://${req.headers.host || host}`);
        const result = await handle(req.method || "GET", url.pathname, parsedBody);

        res.writeHead(result.status, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify(result.body));
      } catch (error) {
        res.writeHead(500, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
      }
    });

    server.listen(port, host, () => {
      console.log(`[agent-v8-sidecar] listening on http://${host}:${port}`);
    });
    return server;
  }

  return { handle, listen };
}

if (require.main === module) {
  createSidecarApp({
    skillsPath: process.env.AGENT_V8_SKILLS_PATH || "./skills",
    maxContextMessages: Number(process.env.AGENT_V8_MAX_CONTEXT_MESSAGES || 30),
    logLevel: (process.env.AGENT_V8_LOG_LEVEL as SidecarConfig["logLevel"]) || "info",
  }).listen();
}
