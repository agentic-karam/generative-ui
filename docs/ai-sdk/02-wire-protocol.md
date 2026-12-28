# 02 Wire protocol

The response to a chat request is a Server-Sent Events stream. Each event is one JSON object, a `UIMessageChunk`, and the stream ends with a literal `[DONE]`. The bundled docs call this the data stream protocol or the UI message stream protocol (`04-ai-sdk-ui/50-stream-protocol.mdx`); this chapter calls it the UI message stream.

It is worth knowing by heart because it is the contract between the two halves of the SDK. A server in any language that emits these frames works with `useChat`; a client in any language that reads them works with `streamText`. In Zuesly the same frames are also what the run log stores and what the stream inspector shows.

![Chunks arrive in order; each adds a part, updates one, or leaves nothing behind](images/message-assembly.svg)

## Framing

A frame is `data: `, a JSON object, and a blank line. Nothing else: no `event:` field, no `id:` field.

```
data: {"type":"start","messageId":"01JZ…","messageMetadata":{"runId":"01JZ…","model":"mock","startedAt":1760500000000}}

data: {"type":"start-step"}

data: {"type":"text-delta","id":"mock-0-t","delta":"I'll b"}

data: [DONE]

```

Zuesly writes the frames itself, because its responses are tails of a Redis Stream and not a live `streamText` call. `apps/api/src/http/sse.ts`:

```ts
for await (const event of tailRun(runId, abort.signal)) {
  controller.enqueue(encoder.encode(event.type === 'chunk' ? `data: ${event.json}\n\n` : ': keepalive\n\n'));
}
if (!abort.signal.aborted) controller.enqueue(encoder.encode('data: [DONE]\n\n'));
```

`: keepalive` is an SSE comment line. A line starting with a colon is ignored by an SSE parser, so it keeps an idle connection open through proxies without the client seeing a chunk. The protocol page mentions "keep-alive through ping" as a reason for choosing SSE but defines no ping chunk on the wire; Zuesly's comment line is its own, sent after 15 seconds without a chunk (`KEEPALIVE_MS` in `apps/api/src/services/run-log.ts`).

When the response comes straight from a model call, the SDK does the framing: `createUIMessageStreamResponse({ stream })` on web-standard servers, `pipeUIMessageStreamToResponse` on Node's `ServerResponse`.

### Headers

The SDK exports the headers a UI message stream response must carry as `UI_MESSAGE_STREAM_HEADERS`. Their values, from `ai/dist`:

```js
const UI_MESSAGE_STREAM_HEADERS = {
  "content-type": "text/event-stream",
  "cache-control": "no-cache",
  connection: "keep-alive",
  "x-vercel-ai-ui-message-stream": "v1",
  "x-accel-buffering": "no"
};
```

The protocol page singles one out: "When you provide data streams from a custom backend, you need to set the `x-vercel-ai-ui-message-stream` header to `v1`." `x-accel-buffering: no` tells nginx-style proxies not to buffer.

Zuesly spreads the constant and adds the run id, so a client or a test can learn which run it is tailing:

```ts
return new Response(body, {
  headers: { ...UI_MESSAGE_STREAM_HEADERS, 'x-zuesly-run-id': runId, 'x-accel-buffering': 'no' },
});
```

In development the response passes through the Next.js rewrite of `/api/*`. `apps/web/next.config.ts` sets `compress: false` for that reason: gzip would hold frames back until a buffer fills.

## The chunks

Every chunk has a `type`. The examples marked *captured* are real frames from Zuesly's mock model run through `streamText` and `toUIMessageStream` (ids shortened); the others are the examples from the protocol page. Field lists come from the `UIMessageChunk` type in `ai/dist`.

### Message lifecycle

| Type | Fields | Effect on the client |
| --- | --- | --- |
| `start` | `messageId?`, `messageMetadata?` | begins the assistant message; `messageId` becomes its id |
| `finish` | `finishReason?`, `messageMetadata?` | ends the message; metadata is merged |
| `message-metadata` | `messageMetadata` | merges into `message.metadata`, at any point |
| `abort` | `reason?` | the run was aborted on the server |
| `error` | `errorText` | the client raises an `Error(errorText)` |

```
data: {"type":"start","messageId":"msg_123","messageMetadata":{"createdAt":1760500000000}}
data: {"type":"message-metadata","messageMetadata":{"model":"gpt-4o"}}
data: {"type":"finish","finishReason":"stop","messageMetadata":{"totalTokens":123}}
data: {"type":"abort","reason":"AbortError: This operation was aborted"}
data: {"type":"error","errorText":"An error occurred."}
```

The `abort` and `error` lines are captured; the first three are from the protocol page.

- `finishReason` "must be one of `stop`, `length`, `content-filter`, `tool-calls`, `interrupted`, `error`, or `other`" (protocol page).
- Metadata from all three carriers is merged, not replaced: "Metadata from `start`, `message-metadata`, and `finish` parts is merged into `message.metadata` on the client instead of replacing it." Zuesly relies on this to send `startedAt` in `start`, `firstTokenAt` in a `message-metadata` when the first token arrives, and token counts in `finish`. [Chapter 5](05-data-parts-and-metadata.md) has the detail.
- The protocol page says of `error`: "The error parts are appended to the message as they are received." The bundled runtime does something else: on an `error` chunk it calls its error handler with `new Error(chunk.errorText)`, which `useChat` turns into `status: 'error'` (`case "error"` in `ai/dist/ui-runtime-*.js`). Treat an `error` chunk as ending the response in the error state, not as a part to render.
- `abort` is what makes `isAborted` true in the server's `onEnd`. A captured aborted run reports `outcome: { status: 'aborted' }, isAborted: true`, and the text or reasoning part that was open keeps `state: 'streaming'`.

### Steps

| Type | Fields | Effect on the client |
| --- | --- | --- |
| `start-step` | none | appends a `step-start` part |
| `finish-step` | `runningToolResults?`, `lateToolCallIds?` | closes the step; no part of its own |
| `reset-step` | none | removes the parts added since the last `start-step` |

```
data: {"type":"start-step"}
data: {"type":"finish-step"}
data: {"type":"reset-step"}
```

A step is one model call. The protocol page explains why the boundary is on the wire at all: `finish-step` "is necessary to correctly process multiple stitched assistant calls, e.g. when calling tools in the backend, and using steps in `useChat` at the same time." `reset-step` exists for a retried step whose partial output must be discarded; Zuesly never emits it. Zuesly counts `start-step` chunks to fill `steps` in the message metadata.

### Text and reasoning

Both use a start, delta, end triple tied together by `id`.

```
data: {"type":"reasoning-start","id":"mock-0-r"}
data: {"type":"reasoning-delta","id":"mock-0-r","delta":"The owner wa"}
data: {"type":"reasoning-end","id":"mock-0-r"}
data: {"type":"text-start","id":"mock-0-t"}
data: {"type":"text-delta","id":"mock-0-t","delta":"I'll b"}
data: {"type":"text-end","id":"mock-0-t"}
```

All captured. The `id` identifies a block within the message, so two text blocks in one step (text, a tool call, more text) stay separate parts. The resulting part carries `state: 'streaming'` until the `-end` chunk and `'done'` after. `text-end` may also carry `citations` (from the types).

Reasoning is sent only if the server allows it. The types give the default for `sendReasoning` as true; Zuesly passes `sendReasoning: true` explicitly so the choice is visible in the code.

### Tool chunks

| Type | Fields | Part state afterwards |
| --- | --- | --- |
| `tool-input-start` | `toolCallId`, `toolName`, `inputEncoding?`, `dynamic?`, `providerExecuted?` | `input-streaming` |
| `tool-input-delta` | `toolCallId`, `inputTextDelta` | `input-streaming`, `input` is the partial JSON parsed so far |
| `tool-input-available` | `toolCallId`, `toolName`, `input` | `input-available` |
| `tool-input-error` | `toolCallId`, `toolName`, `input`, `errorText` | `output-error` |
| `tool-approval-request` | `approvalId`, `toolCallId`, `reason?`, `isAutomatic?`, `approvalDescriptor?`, `signature?` | `approval-requested` |
| `tool-approval-response` | `approvalId`, `approved`, `reason?` | `approval-responded` |
| `tool-output-available` | `toolCallId`, `output`, `preliminary?` | `output-available` |
| `tool-output-error` | `toolCallId`, `errorText` | `output-error` |
| `tool-output-denied` | `toolCallId` | `output-denied` |

Captured, in the order a `writeFile` call produces them:

```
data: {"type":"tool-input-start","toolCallId":"mock-0-call-0","toolName":"writeFile","dynamic":false}
data: {"type":"tool-input-delta","toolCallId":"mock-0-call-0","inputTextDelta":"{\"path\":\"index.html\",\"content\":\"<!doctype html>\\"}
data: {"type":"tool-input-available","toolCallId":"mock-0-call-0","toolName":"writeFile","input":{"path":"index.html","content":"<!doctype html>…"}}
data: {"type":"tool-output-available","toolCallId":"mock-0-call-0","output":{"path":"index.html","bytes":515,"created":true},"dynamic":false}
```

A failed execution, an approval request, and the two ways an approval ends, also captured:

```
data: {"type":"tool-output-error","toolCallId":"mock-0-call-0","errorText":"Error: No file at x","dynamic":false}
data: {"type":"tool-approval-request","approvalId":"aitxt-…","toolCallId":"mock-0-call-0"}
data: {"type":"tool-output-available","toolCallId":"mock-0-call-0","output":{"path":"app.js","deleted":true},"dynamic":false}
data: {"type":"tool-output-denied","toolCallId":"mock-0-call-0"}
```

Things the captures show that the protocol page does not:

- **There is no `tool-input-end` chunk.** The provider's `tool-input-end` stops at layer 2. The client learns the input is complete from `tool-input-available`.
- **`tool-input-delta` is raw text.** Each delta is a slice of the JSON string, split wherever the model's tokens fell, here in the middle of an escape sequence. The client concatenates and runs a partial-JSON parser to give `part.input` while streaming. With `inputEncoding: 'text'` on `tool-input-start` the accumulated text is used directly as a string input (protocol page).
- **Tool calls of one step arrive before any of their outputs.** The mock emits three `writeFile` calls and an `updateRoadmap` call in one step; the capture has four `tool-input-available` chunks and then four `tool-output-available` chunks. Match them by `toolCallId`, never by position.
- **`dynamic: false`** is present on tool chunks for statically defined tools.
- **`tool-input-error` and `tool-output-error` exist.** The protocol page documents neither. Both are in the `UIMessageChunk` type, the chatbot tool guide describes the `output-error` state they lead to, and `tool-output-error` is captured above.
- **After an approval, the outcome chunk comes before `start-step`.** The continued request's stream is `start`, then `tool-output-available` (or `tool-output-denied`) for the approved call, then `start-step` for the model's next turn.

`tool-approval-response` is not in the captures: in Zuesly the approval decision is made in the browser and travels in the next request body, not in a stream. The protocol page shows it for decisions recorded by the server:

```
data: {"type":"tool-approval-response","approvalId":"approval_123","approved":false,"reason":"User denied the request"}
```

[Chapter 4](04-tools-and-generative-ui.md) covers what these states mean for rendering.

### Data chunks

```
data: {"type":"data-agent-phase","data":{"phase":"thinking"},"transient":true}
data: {"type":"data-file-change","id":"file:index.html","data":{"path":"index.html","op":"create","bytes":515}}
```

The first line is captured; the second is the shape `run-agent.ts` writes for a file change. Any `type` starting with `data-` is an application-defined chunk. The protocol page shows only `type` and `data`; the type adds two optional fields that carry most of the behaviour:

```ts
type DataUIMessageChunk<DATA_TYPES extends UIDataTypes> = ValueOf<{ [NAME in keyof DATA_TYPES & string]: {
  type: `data-${NAME}`;
  id?: string;
  data: DATA_TYPES[NAME];
  transient?: boolean;
}; }>;
```

- `transient: true`: the chunk is delivered to `onData` and never becomes a part.
- `id`: a later chunk with the same `type` and `id` replaces the earlier part's `data` in place.

Zuesly's four data chunks are declared in `packages/contracts/src/messages.ts` and written in `apps/api/src/agent/run-agent.ts`:

| Chunk | Transient | `id` | Written when |
| --- | --- | --- | --- |
| `data-agent-phase` | yes | none | the run changes phase |
| `data-preview-refresh` | yes | none | a tool changed a file |
| `data-file-change` | no | `file:<path>` | a tool changed a file |
| `data-version` | no | `version:<id>` | the working tree was snapshotted |

[Chapter 5](05-data-parts-and-metadata.md) is about these.

### Chunks Zuesly does not emit

They are part of the protocol and a general-purpose client should expect them. Examples are from the protocol page.

```
data: {"type":"source-url","sourceId":"https://example.com","url":"https://example.com"}
data: {"type":"source-document","sourceId":"https://example.com","mediaType":"file","title":"Title"}
data: {"type":"file","url":"https://example.com/file.png","mediaType":"image/png","filename":"chart.png"}
data: {"type":"reasoning-file","url":"data:image/png;base64,iVBOR...","mediaType":"image/png"}
data: {"type":"custom","kind":"openai.compaction","providerMetadata":{"openai":{"itemId":"cmp_123"}}}
data: {"type":"steering-message","id":"steer-1","parts":[{"type":"text","text":"I meant Paris, Texas."}]}
```

| Type | What it is |
| --- | --- |
| `source-url`, `source-document` | references the model used; sent only with `sendSources: true` (the types give its default as false) |
| `file` | a file the model generated |
| `reasoning-file` | a file produced as part of reasoning |
| `custom` | provider-specific content; `kind` is `{provider}.{provider-type}` |
| `steering-message` | experimental: a user message added to a run in progress |

## One run, whole

The order of a build run, with the deltas removed. The unmarked lines are a capture of what `toUIMessageStream` emits for the mock model's build; the marked lines are Zuesly's own chunks, placed where `run-agent.ts` writes them.

```
start                      ← Zuesly: messageId, runId, model, startedAt
data-agent-phase           ← Zuesly, transient: thinking
start-step
reasoning-start
message-metadata           ← Zuesly: firstTokenAt, written just before the first delta
data-agent-phase           ← Zuesly, transient: streaming
reasoning-delta ×n, reasoning-end
text-start, text-delta ×n, text-end
tool-input-start, tool-input-delta ×n, tool-input-available     (writeFile index.html)
tool-input-start, tool-input-delta ×n, tool-input-available     (writeFile styles.css)
tool-input-start, tool-input-delta ×n, tool-input-available     (writeFile app.js)
tool-input-start, tool-input-delta ×n, tool-input-available     (updateRoadmap)
data-agent-phase           ← Zuesly, transient: tooling, once per tool execution
data-file-change           ← Zuesly, from inside writeFile's execute, once per changed file
data-preview-refresh       ← Zuesly, transient, once per changed file
tool-output-available ×4
finish-step
start-step
text-start, text-delta ×n, text-end      (the closing sentence)
finish-step
data-agent-phase           ← Zuesly, transient: saving
data-version               ← Zuesly
data-agent-phase           ← Zuesly, transient: done
finish                     ← Zuesly: finishReason, finishedAt, steps, token counts
[DONE]                     ← sse.ts
```

The positions of Zuesly's chunks follow from where `run-agent.ts` writes them: `firstTokenAt` and the `streaming` phase go out when the first `text-delta`, `reasoning-delta` or `tool-input-start` passes through, `phase('tooling')` is in `onToolExecutionStart`, the file chunks are written by the `onFileChange` callback that `execute` calls, and the version and `finish` come after the loop over the model's chunks has ended. Within a step, how the `tooling`, file and output chunks of several tools interleave depends on when each `execute` settles; match them by `toolCallId` and by the path in `data`, not by position. Print a real one with the integration test's helper: `readChunks` in `apps/api/test/helpers.ts` splits a response on blank lines and parses each `data:` frame, and `GET /api/threads/:threadId/runs/:runId/chunks` returns the stored log of any finished run.

The test for a build asserts on this sequence at its edges. `apps/api/test/chat.test.ts`:

```ts
expect(types[0]).toBe('start');
expect(types.at(-1)).toBe('finish');
expect(types).toContain('reasoning-delta');
expect(types).toContain('tool-input-delta');
expect(types).toContain('tool-output-available');
expect(types).toContain('data-file-change');
expect(types).toContain('data-version');
```

## What a stream must satisfy

Collected from the sections above, the rules a hand-written stream has to keep:

1. Exactly one `start` and one `finish` per assistant message. When composing streams, the outer one owns both ([chapter 1](01-mental-model.md#createuimessagestream-owning-the-message)).
2. Every `-delta` and `-end` names the `id` of a block that was started.
3. Tool chunks for one call share a `toolCallId`.
4. A resumed stream that replays from the beginning must repeat the original `start` with the same `messageId`, so the client replaces the partial message and does not append a second one. Zuesly's replay is the stored log, so this holds by construction. [Chapter 6](06-persistence-and-resume.md) and [streaming and resume](../architecture/02-streaming-and-resume.md) cover it.
5. `[DONE]` is last.

## The other protocol

The same page documents a text stream protocol: plain text chunks, appended. It is produced with `toTextStream` and `createTextStreamResponse` and consumed with `TextStreamChatTransport`. The page's own note says why Zuesly cannot use it: "Text streams only support basic text data. If you need to stream other types of data such as tool calls, use data streams."

## Inconsistencies met in this chapter

- The protocol page has no `tool-input-error` or `tool-output-error`; the types and a captured stream have both.
- The protocol page says `error` parts are "appended to the message"; the bundled runtime raises them as an error and the message gets no such part.
- The protocol page's data part example shows neither `id` nor `transient`; `04-ai-sdk-ui/20-streaming-data.mdx` and the types document both.
- A doc comment on `ChatTransport.sendMessages` in the types lists chunk names `data-part-start`, `data-part-delta`, `data-part-available`. No such chunks exist in `UIMessageChunk`.

Next: [03 useChat and transport](03-usechat-and-transport.md).
