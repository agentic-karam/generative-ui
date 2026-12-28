# Zuesly architecture

Zuesly is a pnpm workspace with two apps and one shared package.

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js App Router. Renders the editor and proxies `/api/*` to the api |
| `apps/api` | Hono on Node. Routes, the agent, the run log, files, versions, the preview |
| `packages/contracts` | Zod schemas and types both apps import: DTOs, tool schemas, the typed UI message |

The chapters are numbered in reading order.

| Chapter | Read it to learn |
| --- | --- |
| [01 System overview](01-system-overview.md) | Which process does what, on which port, and how a request travels |
| [02 Streaming and resume](02-streaming-and-resume.md) | How a chat run is started, streamed, resumed, stopped and closed |
| [03 Data model](03-data-model.md) | What is stored where, and how files and versions share blobs |
| [04 Agent and tools](04-agent-and-tools.md) | How one agent turn is assembled from `streamText`, tools and Zuesly's own parts |
| [05 Frontend](05-frontend.md) | How the web app is split between server and client components and renders a streamed reply |
| [06 Preview and visual editor](06-preview-and-visual-editor.md) | How untrusted generated code is displayed and edited safely |
| [07 Scaling to 10k users](07-scaling-to-10k-users.md) | What holds at load, what does not, and what to build next |

The AI SDK itself is explained in [../ai-sdk/README.md](../ai-sdk/README.md). These chapters say what Zuesly does with it.

## Where to look in the code

| Concern | File |
| --- | --- |
| Env, ports, model selection | `apps/api/src/config.ts` |
| Route table | `apps/api/src/http/app.ts`, `apps/api/src/routes/*.ts` |
| Starting, finalizing, resuming and stopping a run | `apps/api/src/services/chat.ts` |
| The run log on Redis | `apps/api/src/services/run-log.ts` |
| The SSE response | `apps/api/src/http/sse.ts` |
| The agent turn | `apps/api/src/agent/run-agent.ts`, `apps/api/src/agent/tools.ts` |
| Tables | `apps/api/src/db/schema.ts` |
| Files and versions | `apps/api/src/services/files.ts` |
| Preview and visual edits | `apps/api/src/services/preview.ts`, `preview-bridge.ts`, `visual-edit.ts` |
| Redis keys and TTLs | `apps/api/src/lib/redis.ts` |
| Shared shapes | `packages/contracts/src/*.ts` |
