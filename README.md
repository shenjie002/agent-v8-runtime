# Agent V8 Runtime

[![License: Dual](https://img.shields.io/badge/License-MIT%20%2B%20Pro-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18-green.svg)](https://nodejs.org)
[![Tests](https://img.shields.io/badge/Tests-40%20passed-brightgreen.svg)](#testing)

Languages: English | [简体中文](./README.zh-CN.md)

Agent V8 Runtime is a dynamic Skill JIT injection engine and agent runtime kernel.
Instead of stuffing every SOP into one giant system prompt, it activates the right skills at runtime, manages context as a first-class resource, and decides completion through acceptance checks.

## Current Positioning

The project has evolved from a demo runner into a layered runtime architecture:

- StateEngine: identifies intent, phase, failure type, and task signals
- SkillRuntime: activates, ranks, scores, and tracks skills
- ContextManager: manages hot context, cold context, and summary compaction
- AcceptanceEngine: gates completion so the model cannot finish just by saying "done"
- V8Runtime: standalone orchestration runner / demo executor
- V8Middleware: runtime layer for embedding into existing agent hosts

## Core Idea

Inspired by V8 engine design:

| V8 Engine | Agent V8 Runtime |
|-----------|------------------|
| JS source → AST | User input → StateEngine |
| JIT compile hot functions | Activate matching skills just-in-time |
| GC reclaims memory | ContextManager compacts stale context |
| Event loop | Execute → feedback → acceptance → continue/finish |

## Quick Start

```bash
npm install agent-v8-runtime

# or clone the repo
git clone https://github.com/shenjie002/agent-v8-runtime.git
cd agent-v8-runtime
npm install && npm run build
```

## Entry Points for Agents / OpenClaw / Hermes

If this README is being read by another agent, start here:

```text
docs/agent-usage.zh-CN.md                 # detailed execution guide for agents
src/examples/openclaw-integration.ts      # minimal OpenClaw / TS agent integration example
examples/hermes-sidecar-client.py         # minimal Hermes / Python sidecar client example
docs/integration-openclaw.zh-CN.md        # OpenClaw integration guide
docs/integration-hermes.zh-CN.md          # Hermes integration guide
src/server/sidecar.ts                     # HTTP sidecar for Hermes / Python hosts
```

One-line rule:

- OpenClaw / TS hosts: prefer direct integration via `createAdapter()`
- Hermes / Python hosts: prefer the Node sidecar via `src/server/sidecar.ts`
- Do not treat this project as a plain markdown skill; it is a runtime layer

## How to Use This Project

There are 3 common ways to use Agent V8 Runtime.

### 1. Use it as a standalone demo runner

Best for:
- demonstrating the runtime loop
- validating skill injection / context compaction / acceptance gates locally
- building a minimal runnable example

```bash
# mock demo, no API key required
npm run demo

# interactive mode
node dist/cli.js chat

# one-shot task
node dist/cli.js run "Create a Node.js project for me"
```

In this mode, `V8Runtime` handles:
- state recognition
- skill activation
- context management
- LLM calls
- action execution
- acceptance decisions

### 2. Use it as middleware inside an existing agent framework

Best for:
- Hermes
- OpenClaw
- LangChain / LangGraph
- custom agent loops
- any host that already has LLM and tool execution capabilities

You do not need to replace the host framework's LLM or tool stack. Just hook V8 Runtime into the right lifecycle points.

```ts
import { createAdapter } from "agent-v8-runtime";

const v8 = createAdapter({ skillsPath: "./skills" });

const enhanced = v8.enhanceMessages(messages);   // before LLM: inject skills / compact context
const response = await yourLlm.call(enhanced);   // keep using the host LLM
v8.onLlmResponse(response);                      // after LLM: update runtime state
v8.onToolResult("terminal", toolOutput);       // after tool execution: feed results back
```

In this mode, the project acts as a runtime layer, not a replacement for the host.

### 3. Use the runtime kernel components directly

Best for:
- building your own agent runtime
- reusing only one subsystem
- composing State / Skill / Context / Acceptance independently

```ts
import {
  StateEngine,
  SkillRuntime,
  ContextManager,
  AcceptanceEngine,
  SkillLoader,
} from "agent-v8-runtime";

const loader = new SkillLoader("./skills");
const stateEngine = new StateEngine();
const skillRuntime = new SkillRuntime(loader);
const contextManager = new ContextManager({ maxHotMessages: 6 });
const acceptanceEngine = new AcceptanceEngine();

const state = stateEngine.analyze("npm test failed", loader.getRegistry());
const skills = skillRuntime.activateForState(state);
contextManager.addMessage({ role: "user", content: "Fix the failing tests" });
const messages = contextManager.buildMessages();
```

In this mode, you use it as a runtime kernel library.

## Connect a Real LLM

```bash
# OpenAI
export OPENAI_API_KEY=***
export AGENT_V8_PROVIDER=openai

# Anthropic
export ANTHROPIC_API_KEY=***
export AGENT_V8_PROVIDER=anthropic
```

## Add a Custom Skill

Create a `.md` file under `skills/`:

```markdown
---
name: My Custom SOP
triggers: [keyword1, keyword2, keyword3]
priority: 5
---

# SOP Body
1. First step...
2. Second step...
```

When input matches the configured triggers, the skill is activated by SkillRuntime and injected into the current context.

## Runtime Kernel API

```ts
import {
  StateEngine,
  SkillRuntime,
  ContextManager,
  AcceptanceEngine,
  SkillLoader,
} from "agent-v8-runtime";

const loader = new SkillLoader("./skills");
const state = new StateEngine().analyze("npm test failed", loader.getRegistry());
const skills = new SkillRuntime(loader).activateForState(state);
const context = new ContextManager({ maxHotMessages: 6 });
const acceptance = new AcceptanceEngine();
```

## Project Structure

```text
src/
├── cli.ts
├── index.ts
├── types.ts
├── engine/
│   ├── V8Runtime.ts
│   ├── SkillLoader.ts
│   ├── LlmAdapter.ts
│   └── EventBus.ts
├── runtime/
│   ├── StateEngine.ts
│   ├── SkillRuntime.ts
│   ├── ContextManager.ts
│   └── AcceptanceEngine.ts
├── middleware/
│   └── V8Middleware.ts
├── integrations/
│   ├── adapter.ts
│   ├── hermes.ts
│   └── langchain.ts
├── tools/
│   └── FileExecutor.ts
└── utils/
    ├── ConfigLoader.ts
    └── Logger.ts
skills/
```

## Open Source vs Pro

| Feature | Open Source (MIT) | Pro |
|---------|:-:|:-:|
| StateEngine | ✅ | ✅ |
| SkillRuntime | ✅ | ✅ |
| ContextManager | ✅ | ✅ |
| AcceptanceEngine | ✅ | ✅ |
| SkillLoader | ✅ | ✅ |
| Middleware interface | ✅ | ✅ |
| Event system | ✅ | ✅ |
| Base skill library | ✅ | ✅ |
| Closed-loop execution engine | — | ✅ |
| Real LLM adapters | — | ✅ |
| Framework integration adapters | — | ✅ |
| CLI tooling | — | ✅ |
| Advanced skill packs | — | ✅ |

The open-source layer is MIT licensed. Pro source is visible but requires a separate commercial license for business use. See [LICENSE](./LICENSE).

## Testing

```bash
npm run test:build
```

## License

Dual License — MIT + Proprietary. See [LICENSE](./LICENSE) for details.
