# 07. What Zuesly does not use

Zuesly exercises one path through the SDK in depth: `streamText` with tools, a composed UI message stream, typed UI messages, persistence and resume. The SDK is much wider than that. This chapter lists what the bundled docs document that Zuesly has not built on, with what each thing is and when it would earn a place.

Every entry cites the page it comes from, relative to `apps/api/node_modules/ai/docs/`. Nothing here was run in Zuesly; descriptions are taken from those pages. Names prefixed `experimental_` are exported that way by the SDK and may change.

To see what the installed version documents, list the directory: `find apps/api/node_modules/ai/docs -name '*.mdx' | sort`.

## How to read this list

"Not used" means no file under `apps/api/src` or `packages/contracts/src` calls it. Check with a search, for example `grep -rn "Output\." apps/api/src`. A few entries are things Zuesly's API is shaped to work with on the client (`sendAutomaticallyWhen`, `resume`) but that have no caller yet because the web chat client is still being written; those are covered in chapters 03 to 06, not here.

## Text and structured output

| Feature | What it is | Reach for it when | Doc |
| --- | --- | --- | --- |
| `generateText` | The non-streaming counterpart of `streamText`: one awaited result | Work no person is watching: a background job, a title generator, an eval | `03-ai-sdk-core/05-generating-text.mdx` |
| Structured output with `output` | `generateText` or `streamText` with `output: Output.object({ schema })` (also `Output.array`, `Output.choice`, `Output.json`, `Output.text`). The result is validated against the schema and can be combined with tool calling in the same request | The answer must be data: a classification, an extracted record, a plan with fixed fields | `03-ai-sdk-core/10-generating-structured-data.mdx` |
| `experimental_decide` | Answers Choice, Score and Boolean questions against shared state | Many small typed judgements over the same context | `03-ai-sdk-core/32-decisions.mdx` |
| `experimental_extract` | Extracts typed field values from shared state | Pulling a fixed set of fields out of documents | `03-ai-sdk-core/33-extractions.mdx` |
| `smoothStream` | A transform for `streamText` that buffers and releases text and reasoning in even chunks | Provider output arrives in bursts and the text should read steadily | `07-reference/01-ai-sdk-core/80-smooth-stream.mdx` |
| `experimental_streamTextLowMemory` | The `streamText` engine without a replay buffer or unused final results | Very long streams where memory per request matters | `07-reference/01-ai-sdk-core/02-stream-text-low-memory.mdx` |
| Reasoning control | A top-level `reasoning` parameter that works across providers | Tuning how much a model thinks, per call | `03-ai-sdk-core/26-reasoning.mdx` |
| Batch | `experimental_startBatch` and related functions for asynchronous provider batches | Large offline workloads where latency does not matter | `03-ai-sdk-core/42-batch.mdx` |

A note on `generateObject` and `streamObject`, which many tutorials still show. The v7 docs have no guide page for them. They appear only as deprecated: the warnings table in `04-ai-sdk-ui/21-error-handling.mdx` says "Use `generateText` with `output` instead of `generateObject`" and the same for `streamObject`, and `03-ai-sdk-core/60-telemetry.mdx` has a section titled "Deprecated object APIs (generateObject / streamObject)". The v7 migration guide still names them in lists of functions that accept `prompt` or `messages`. Treat `output` on `generateText` and `streamText` as the current API.

Where structured output would fit in Zuesly: the roadmap. Today the agent records a plan by calling the `updateRoadmap` tool. A dedicated planning call with `Output.object` would give a validated plan without a tool round trip, at the cost of a second model call.

## Tools beyond function tools

Zuesly's tools are all function tools defined with `tool()`. Most have a server `execute`; `askChoice` has none and is answered by the browser; `deleteFile` sits behind approval. See [04-tools-and-generative-ui.md](04-tools-and-generative-ui.md) and [../architecture/04-agent-and-tools.md](../architecture/04-agent-and-tools.md).

| Feature | What it is | Reach for it when | Doc |
| --- | --- | --- | --- |
| MCP client tools | `createMCPClient` from `@ai-sdk/mcp` connects to a Model Context Protocol server and exposes its tools to `streamText` | The tools already exist behind an MCP server, or users bring their own integrations | `03-ai-sdk-core/16-mcp-tools.mdx` |
| MCP Apps | Connecting to MCP Apps and rendering their interactive tool UIs | A tool ships its own UI | `03-ai-sdk-core/17-mcp-apps.mdx` |
| MCP events | The MCP webhook events contract and APIs for subscribing and verifying | An MCP server needs to push events to the app | `03-ai-sdk-core/17-mcp-events.mdx` |
| Provider-defined tools | The provider specifies the schema and description; the application supplies `execute` | A provider's model was trained on a specific tool shape | `02-foundations/04-tools.mdx` |
| Provider-executed tools | Tools that "run entirely on the provider's servers" | Web search, code execution or similar hosted by the provider | `02-foundations/04-tools.mdx` |
| `dynamicTool` | A tool whose input and output types are not known at compile time | Tools loaded at runtime, for example from user configuration | `07-reference/01-ai-sdk-core/22-dynamic-tool.mdx` |
| First-party tools | Tools shipped by the SDK with schema, description and execution logic | A standard capability that should not be hand-written | `03-ai-sdk-core/18-tools.mdx` |
| Tool search | `toolSearch` lets a model discover tools on demand | The tool list is too large to send on every call | `03-ai-sdk-core/19-tool-search.mdx` |
| Code mode | `experimental_codeModeTool`: the model writes JavaScript or TypeScript that calls the tools, run in an isolated QuickJS sandbox | Many independent tool calls that should run concurrently or be combined in code | `03-ai-sdk-core/18-code-mode.mdx` |
| `repairToolCall` | A hook that tries to repair a tool call whose input failed validation | A model that often produces slightly invalid tool input | `03-ai-sdk-core/15-tools-and-tool-calling.mdx` |
| `toolChoice`, `activeTools` | Force or restrict which tools the model may call | A step must call a particular tool, or must not call some | `03-ai-sdk-core/15-tools-and-tool-calling.mdx` |
| Runtime and tool context | Typed context passed to tools at call time | Tools need per-request data without closing over it | `03-ai-sdk-core/17-runtime-and-tool-context.mdx` |
| Policy tool approvals | Tool authorization rules as code with `@ai-sdk/policy-opa` and Open Policy Agent | Approval rules are owned by a policy team, not the application | `03-agents/06-policy-tool-approvals.mdx` |

Zuesly binds each tool to its app by closure (`createTools({ appId, mode, onFileChange })` in `apps/api/src/agent/tools.ts`), which is why it has not needed tool context. Plan mode is enforced inside `execute` (`refuseInPlanMode`); `activeTools` would be the SDK's way to not offer the write tools at all in that mode.

For Zuesly, provider-executed tools and MCP both collide with a standing rule: the generated app is self-contained, and text from tool results is data, never instruction. Any tool that fetches from the network needs that boundary thought through first. `06-advanced/11-secure-url-fetching.mdx` is the SDK's page on that subject.

## Agents and loops

Zuesly runs its loop with `streamText` and `stopWhen: isStepCount(MAX_STEPS)`. The SDK has a layer above that.

| Feature | What it is | Reach for it when | Doc |
| --- | --- | --- | --- |
| `ToolLoopAgent` | A class that bundles model, instructions and tools into a reusable agent with `generate` and `stream` | The same agent is called from several places, or handed to a transport | `03-agents/02-building-agents.mdx` |
| `prepareStep` | A per-step hook that can change model, tools, messages and more between steps | Step two should differ from step one: a cheaper model, a narrower tool set, compacted history | `03-agents/04-loop-control.mdx` |
| Call options | Type-safe runtime inputs that configure an agent per call | One agent definition, several modes | `03-agents/05-configuring-call-options.mdx` |
| Workflow patterns | Patterns for chaining, routing and evaluating model calls | A task is better split into fixed stages than left to one loop | `03-agents/03-workflows.mdx` |
| Subagents | An agent a parent invokes through a tool; it runs autonomously and returns a result | A context-heavy subtask should not fill the main conversation | `03-agents/06-subagents.mdx` |
| Memory | Persistent memory through provider-defined tools, memory providers or a custom tool | The agent should remember across threads | `03-agents/06-memory.mdx` |
| Compaction | Composable helpers over `ModelMessage[]` for shrinking long conversations, usable inside `prepareStep` | Threads outgrow the context window | `03-ai-sdk-core/22-compaction.mdx` |
| `pruneMessages` | Prunes or filters an array of `ModelMessage` objects | Old reasoning or tool calls should not be re-sent | `07-reference/02-ai-sdk-ui/32-prune-messages.mdx` |
| Durability, `WorkflowAgent` | Durable execution that checkpoints model and tool results outside the process, from `@ai-sdk/workflow` | A run must survive a process restart and continue | `03-agents/07-durability.mdx`, `03-agents/07-workflow-agent.mdx` |
| Harnesses | Running complete agent runtimes (the docs name Claude Code, Codex and Pi) through one AI SDK surface | Delegating to an existing coding-agent runtime | `03-ai-sdk-harnesses/01-overview.mdx` |
| Terminal UI | Running an agent in an interactive terminal | A CLI front end for the same agent | `03-agents/08-terminal-ui.mdx` |
| Chat platforms | Running agents in Slack, Microsoft Teams, Discord and others with Chat SDK | The agent should live where a team already talks | `03-agents/09-chat-platforms.mdx` |
| eve | An open-source agent framework built on the AI SDK for durable, long-running work | Adopting a framework instead of assembling the pieces | `03-agents/10-eve.mdx` |

Two of these map onto known gaps in Zuesly.

**Compaction.** Zuesly sends the whole thread on every run (`convertToModelMessages(input.history, { tools })`), including every `writeFile` input with full file content. Long threads will hit the context limit. `prepareStep` with the compaction helpers, or `pruneMessages` on the converted model messages, is the SDK's answer.

**Durability.** Zuesly's run survives a client disconnect but not a process death: the producer is an in-process loop, and a run whose process died is closed out as failed on the next resume attempt (`resumableRun` in `apps/api/src/services/chat.ts`). The durability page describes exactly this boundary: by default a loop "runs in the process that started it. If that process exits, the application must recover the interrupted work." `WorkflowAgent` is the SDK's route to a run that continues after a restart.

No file under `apps/api/src` imports `ToolLoopAgent`; the loop is `streamText`.

## UI hooks and transports

| Feature | What it is | Reach for it when | Doc |
| --- | --- | --- | --- |
| `useCompletion` | A hook for single text completions with managed input state, no message list | Autocomplete, a rewrite button, a one-shot generator | `04-ai-sdk-ui/05-completion.mdx` |
| `useObject` | A hook that renders a structured JSON object as it streams | A form or card that fills in field by field | `04-ai-sdk-ui/08-object-generation.mdx` |
| `experimental_useRealtime` | A hook for realtime sessions | Voice conversations in the browser | `07-reference/02-ai-sdk-ui/05-use-realtime.mdx` |
| `DirectChatTransport` | A transport that calls an agent in-process, without HTTP | Server-side rendering, tests without a network, single-process apps | `07-reference/02-ai-sdk-ui/50-direct-chat-transport.mdx` |
| `WebSocketChatTransport` | A transport that sends requests and receives chunks over one persistent WebSocket | Many short turns where connection setup dominates, or a platform that already has a socket | `07-reference/02-ai-sdk-ui/51-websocket-chat-transport.mdx` |
| `WorkflowChatTransport` | The transport that pairs with `WorkflowAgent` | Chat on top of durable workflow runs | `07-reference/04-ai-sdk-workflow/02-workflow-chat-transport.mdx` |
| Message queueing | `experimental_queue` on `useChat`: messages sent while a response is in progress wait in `experimental_queuedMessages` and are sent one at a time | Users should be able to keep typing during a run | `04-ai-sdk-ui/02-chatbot.mdx` ("Queueing Messages") |
| `readUIMessageStream` | Turns a stream of chunks into a stream of `UIMessage` snapshots outside `useChat` | Consuming a UI message stream in a script, a terminal or a test | `04-ai-sdk-ui/24-reading-ui-message-streams.mdx` |
| Sources | `source` parts for citing URLs or documents in a reply | Retrieval-backed answers that should show where they came from | `04-ai-sdk-ui/20-streaming-data.mdx`, `04-ai-sdk-ui/02-chatbot.mdx` ("Sources") |
| Attachments | Sending files with a message from a `FileList` or file objects | Users upload an image or document for the model to read | `04-ai-sdk-ui/02-chatbot.mdx` ("Attachments") |
| Text streams | A plain text stream protocol instead of the UI message stream | A client that only needs characters | `04-ai-sdk-ui/02-chatbot.mdx` ("Text Streams"), `04-ai-sdk-ui/50-stream-protocol.mdx` |

Message queueing is the one to look at before building the composer. Zuesly's server refuses a second run on a busy thread with a 409 (`run_in_progress`, from the thread lock in `apps/api/src/services/run-lock.ts`). The client can either disable the input during a run or queue; `experimental_queue` does the second inside `useChat`.

`readUIMessageStream` is a natural fit for the stream inspector: recorded chunks from `GET /api/threads/:threadId/runs/:runId/chunks` could be fed through it to show the message as it stood after each chunk.

`WebSocketChatTransport` would not replace Zuesly's run log. The log exists so generation is independent of any connection; a socket changes how chunks travel, not where they are kept.

## React Server Components

`@ai-sdk/rsc` provides `streamUI`, `createStreamableUI`, `createStreamableValue` and the AI and UI state helpers, which stream React components from the server instead of data (`05-ai-sdk-rsc/`). The overview page carries a notice that AI SDK RSC is experimental and recommends AI SDK UI for production, and the section includes a guide for moving off it (`05-ai-sdk-rsc/10-migrating-to-ui.mdx`).

Zuesly renders generative UI the other way: the server streams typed parts, and the client chooses a component per part type and state. That keeps the stream a plain, recordable, replayable log of JSON, which the resume design and the inspector both depend on. A stream of serialized components could not be stored in `runs.chunks` and replayed by another client in the same way.

## Other modalities

| Feature | Function | Doc |
| --- | --- | --- |
| Embeddings | `embed`, `embedMany`, `cosineSimilarity` | `03-ai-sdk-core/30-embeddings.mdx` |
| Reranking | `rerank` | `03-ai-sdk-core/31-reranking.mdx` |
| Image generation | `generateImage` | `03-ai-sdk-core/35-image-generation.mdx` |
| Speech | `generateSpeech` | `03-ai-sdk-core/37-speech.mdx` |
| Transcription | `transcribe` | `03-ai-sdk-core/36-transcription.mdx` |
| Speech translation | see page | `03-ai-sdk-core/36-translation.mdx` |
| Video generation | `experimental_generateVideo` | `03-ai-sdk-core/38-video-generation.mdx` |
| Realtime voice | `experimental_connectRealtime` | `03-ai-sdk-core/36-realtime.mdx` |
| File uploads | `uploadFile`, provider references | `03-ai-sdk-core/39-file-uploads.mdx` |
| Skill uploads | `uploadSkill`, provider references | `03-ai-sdk-core/41-skill-uploads.mdx` |

Embeddings and reranking are the building blocks of retrieval (RAG). Zuesly has no retrieval: the agent sees the file list in its instructions and reads files with a tool. That holds while apps are a handful of small files. An app with many files would need either search as a tool or retrieval over embedded file chunks.

Image generation is the nearest of these to Zuesly's product: a generated app that needs a hero image or an icon. It would arrive as a tool whose `execute` calls `generateImage` and stores the result as a file. Zuesly's file store is text-only today (`blobs.content` is a `text` column), so binary assets are a storage change first.

## Cross-cutting

| Feature | What it is | Reach for it when | Doc |
| --- | --- | --- | --- |
| Language model middleware | `wrapLanguageModel` with middleware that transforms params or results. Built-ins include reasoning extraction, simulated streaming, default settings | Behaviour should apply to every call of a model: guardrails, logging, caching, key sorting | `03-ai-sdk-core/40-middleware.mdx` |
| Provider registry, custom providers | `customProvider`, `createProviderRegistry`: models addressed by string id, with aliases and preset settings | Several providers and models behind one naming scheme | `03-ai-sdk-core/45-provider-management.mdx` |
| Telemetry | OpenTelemetry spans for SDK calls, through the `@ai-sdk/otel` package registered at startup | Tracing model calls, tool calls and token usage in production | `03-ai-sdk-core/60-telemetry.mdx` |
| DevTools | A local viewer for SDK calls, for development only | Inspecting requests and responses while building | `03-ai-sdk-core/65-devtools.mdx` |
| Lifecycle callbacks | `onStart`, `onStepStart`, `onStepEnd`, `onEnd` and tool execution callbacks on core functions | Logging, metrics or side effects at step boundaries | `03-ai-sdk-core/65-lifecycle-callbacks.mdx` |
| Caching | Patterns for caching model responses | Identical requests recur | `06-advanced/04-caching.mdx` |
| Rate limiting | Patterns for limiting requests to an endpoint | Protecting provider spend | `06-advanced/06-rate-limiting.mdx` |
| Error types | Typed errors such as `NoSuchToolError`, `InvalidToolInputError`, `TypeValidationError` | Branching on what went wrong | `03-ai-sdk-core/50-error-handling.mdx`, `07-reference/05-ai-sdk-errors/` |

Notes against Zuesly's code:

**Provider registry.** Zuesly parses `ZUESLY_MODEL` by hand (`apps/api/src/agent/model.ts`: split on the first colon, switch on the provider). A provider registry is the SDK's version of the same idea. The hand-written switch is short, and it lets a missing key fail at resolve time with a message naming the variable, which is the behaviour Zuesly wants.

**Lifecycle callbacks.** Zuesly uses exactly one: `onToolExecutionStart`, to emit the `tooling` phase. Its own `onEnd` is on `createUIMessageStream`, not on `streamText`. Step-level logging (`onStepEnd`) is the obvious next use.

**Telemetry.** Zuesly's observability today is pino logs plus the recorded chunk log per run. That answers "what did the client see" well and "how long did the provider take per step" not at all. The telemetry page is where that would start.

**Middleware and the mock model.** Zuesly's mock is a whole `LanguageModelV4` rather than middleware around a real one; [08-testing-with-mock-models.md](08-testing-with-mock-models.md) explains the choice. The docs' fix for key-order cache misses when `jsonb` cannot be avoided is also middleware (`09-troubleshooting/22-prompt-cache-misses-with-stored-messages.mdx`); Zuesly avoids the problem at the column type instead.

**Rate limiting.** Zuesly has its own fixed-window limiter in Redis (`apps/api/src/services/rate-limit.ts`), applied to chat, login and app creation. It limits requests, not tokens.

## What to learn next, in order

If the goal is depth in the SDK rather than features for Zuesly, this order builds on what the codebase already shows:

1. `prepareStep` and compaction, because they change the loop Zuesly already runs.
2. Structured output with `Output.object`, because it is the other half of "the model returns data".
3. `ToolLoopAgent` and `DirectChatTransport`, to see the same loop behind the agent abstraction and without HTTP.
4. Middleware, by wrapping the mock model with a logging middleware.
5. Telemetry, once there is a real provider to measure.
