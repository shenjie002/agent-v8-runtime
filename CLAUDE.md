# CLAUDE.md — Agent V8 Runtime 入口

请优先遵守同目录下的 AGENTS.md。

本项目是：

```text
Agent Runtime Kernel + Skill JIT Middleware
```

不是普通 prompt，不是普通 markdown skill，不是要替代 Hermes/OpenClaw 的完整 Agent。

如果任务涉及“使用 agent-v8-runtime”“接入 Hermes”“接入 OpenClaw”“Skill JIT”“runtime kernel”，必须先读：

```text
AGENTS.md
docs/agent-usage.zh-CN.md
```

快速决策：

```text
OpenClaw / TS / Node 宿主 -> 使用 createAdapter()
Hermes / Python / 非 TS 宿主 -> 使用 src/server/sidecar.ts HTTP sidecar
```

关键文件：

```text
src/integrations/adapter.ts
src/server/sidecar.ts
src/examples/openclaw-integration.ts
examples/hermes-sidecar-client.py
docs/integration-openclaw.zh-CN.md
docs/integration-hermes.zh-CN.md
```

修改后验证：

```bash
npm run build
npm test
```

如环境支持 rtk：

```bash
rtk npm run build
rtk npm test
```
