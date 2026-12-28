---
paths:
  - "apps/api/src/agent/**"
  - "apps/api/src/routes/chat.ts"
  - "apps/api/src/services/chat.ts"
  - "apps/api/src/http/sse.ts"
  - "apps/web/src/features/chat/**"
  - "packages/contracts/src/messages.ts"
  - "packages/contracts/src/tools.ts"
---

# AI SDK v7

v7 is newer than model training. Before writing or changing a call, read its page in `apps/api/node_modules/ai/docs` and its type in `apps/api/node_modules/ai/dist` (skill `ai-sdk-docs`). If the docs and your memory disagree, the docs win. `docs/08-migration-guides/23-migration-guide-7-0.mdx` lists every rename.

## Names

| Use | Not |
| --- | --- |
| `instructions` | `system` |
| `onEnd`, `onStepEnd` (server: `streamText`, `toUIMessageStream`) | `onFinish`, `onStepFinish` |
| `result.stream` | `result.fullStream` |
| `toUIMessageStream({ stream: result.stream })` with `createUIMessageStreamResponse` | `result.toUIMessageStreamResponse()` |
| `isStepCount(n)` | `stepCountIs(n)` |
| tool `context`, `runtimeContext` | `experimental_context` |
| `telemetry`, `include` | `experimental_telemetry`, `experimental_include` |

`useChat` on the client still takes `onFinish`; that one is correct. No `experimental_` option without a line in the pull request saying why.

## Typed messages

- The message type is `ZueslyUIMessage` from `@zuesly/contracts`. `useChat<ZueslyUIMessage>`, the route and persistence all use it; nothing declares its own message shape.
- Tools are defined once from the schemas in contracts. The client narrows a tool part by its typed `tool-<name>` part, never by string-matching a name.

## Where a value goes

| It is | Send it as |
| --- | --- |
| Part of the transcript, replayed on reload (a file written, a version created) | a data part declared in contracts |
| About the message as a whole (model, usage, timings) | message metadata, validated by `messageMetadataSchema` |
| Progress that means nothing after the run (phase, heartbeat) | a transient data part: `transient: true`, never persisted |

Updating a data part reuses its `id`. Do not put transcript content in metadata or status in the transcript.

## Tool parts

Switch on `part.state` exhaustively: `input-streaming`, `input-available`, `approval-requested`, `approval-responded`, `output-available`, `output-error`, `output-denied` (`docs/04-ai-sdk-ui/03-chatbot-tool-usage.mdx`). Partial input is rendered as partial; an errored tool shows its error and the run goes on.

## Resumable streams

- A client abort is a disconnect, not a stop. `useChat`'s `stop()` and a closed tab only drop the connection; the run keeps writing to the stored stream and the client can rejoin it.
- Stopping is a server action: a route that aborts the model request and closes the stored stream. Wire the stop button to that route.
- Persist in `onEnd`, on the server, where it runs whether or not anyone is connected. Never persist from the client or from a handler that only runs while the response is open.
- The stream must be consumed even with no reader, or `onEnd` never fires: `consumeSseStream` on the response, or `consumeStream`. See `docs/04-ai-sdk-ui/03-chatbot-resume-streams.mdx` and `docs/09-troubleshooting/14-stream-abort-handling.mdx`.
- One active stream per thread, recorded with the thread and cleared in `onEnd`. A second send while one is active is refused.
- On load, run stored messages through `validateUIMessages` with the contracts schemas before they reach the model or the client. Tool and data-part schemas change; stored messages do not.
- Message ids are generated on the server so a resumed stream and the stored message agree.

## Agent loop

- Every loop has a stop condition (`stopWhen`) and a step budget. No unbounded loop.
- Tool `execute` functions validate their input again, check authorisation for the app they touch, and return small, serialisable results. A tool error is returned as a result the model can read, not thrown past the loop.
- The mock model in `src/agent/mock` must produce every part type the real one can, so the UI is testable with no provider.
