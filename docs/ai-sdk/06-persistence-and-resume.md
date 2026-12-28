# 06. Persistence and resume

Two problems look alike and are not:

- **Persistence**: after a reply is finished, the conversation can be loaded again, tomorrow, on another device.
- **Resume**: while a reply is still being generated, a client that lost its connection (reload, closed laptop, dropped network) can pick the stream back up.

The SDK documents a recipe for each. Zuesly follows the persistence recipe closely and replaces the resume recipe with its own run log. This chapter goes through both, side by side with the docs.

Doc paths are relative to `apps/api/node_modules/ai/docs/`. The architecture view of the same code, with sequence diagrams, is in [../architecture/02-streaming-and-resume.md](../architecture/02-streaming-and-resume.md).

## Part 1: persistence

### Store UI messages, not model messages

The docs recommend storing the `useChat` format (`04-ai-sdk-ui/03-chatbot-message-persistence.mdx`):

> The `useChat` message format is different from the `ModelMessage` format. [...] We recommend storing the messages in the `useChat` message format.

A `UIMessage` holds everything the transcript needs to render again: text, reasoning, tool parts with their states, data parts, metadata. A `ModelMessage` holds only what the provider needs. Converting UI to model is a function call (`convertToModelMessages`); going the other way loses information.

Zuesly stores one row per `UIMessage`:

```ts
// apps/api/src/db/schema.ts
export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id').notNull().references(() => threads.id, { onDelete: 'cascade' }),
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    role: text('role').$type<'user' | 'assistant' | 'system'>().notNull(),
    parts: json('parts').$type<unknown[]>().notNull(),
    metadata: json('metadata').$type<Record<string, unknown> | null>(),
    createdAt,
  },
```

### `json`, not `jsonb`

The column type is deliberate, and the docs say why. From the persistence guide:

> If you use prompt caching, store messages in a type that keeps the key order of JSON objects, such as a Postgres `json` or `text` column. Types that reorder keys, such as Postgres `jsonb` or a DynamoDB map, change the request text of tool calls and tool results, which causes cache misses.

The troubleshooting page `09-troubleshooting/22-prompt-cache-misses-with-stored-messages.mdx` shows the failure:

```text
turn 1: "arguments":"{\"query\":\"stackable mugs\",\"limit\":2}"
turn 2: "arguments":"{\"limit\":2,\"query\":\"stackable mugs\"}"
```

Provider prompt caches match on the exact text of the start of a request. A tool call stored as `jsonb` comes back with its keys in another order, the request text changes at that point, and everything after it misses the cache. Nothing errors; the bill goes up. Zuesly's schema carries the same reasoning in a comment above the table. If the messages ever need indexing, the troubleshooting page shows how to keep `json` and add an expression index on `parts::jsonb`.

(That page's diagnostic snippet still uses `stepCountIs`, the pre-v7 name. The v7 name is `isStepCount`; see the migration guide, `08-migration-guides/23-migration-guide-7-0.mdx`.)

### Send only the last message

By default `useChat` posts the whole conversation on every request. Once the server has the history, that is redundant and it lets the client rewrite the past. The docs' fix is `prepareSendMessagesRequest` on the transport:

```tsx
// 04-ai-sdk-ui/03-chatbot-message-persistence.mdx
transport: new DefaultChatTransport({
  api: '/api/chat',
  // only send the last message to the server:
  prepareSendMessagesRequest({ messages, id }) {
    return { body: { message: messages[messages.length - 1], id } };
  },
}),
```

Zuesly's API accepts only that shape. There is no `messages` array in the request schema at all:

```ts
// packages/contracts/src/dto.ts
export const chatRequestSchema = z.object({
  id: z.string(),
  trigger: z.enum(['submit-message', 'regenerate-message']).default('submit-message'),
  /** The new user message, or the assistant message being continued after a tool answer. */
  message: z.unknown().optional(),
  /** With `regenerate-message`: the assistant message to throw away and redo. */
  messageId: z.string().optional(),
  mode: z.enum(['build', 'plan']).default('build'),
});
```

`id` is the thread id, and it is checked against the signed-in user before anything else happens (`requireThread` in `apps/api/src/routes/chat.ts`). The transport options and `trigger` values are covered in [03-usechat-and-transport.md](03-usechat-and-transport.md).

### Rebuild the history on the server, then validate it

The server loads the stored thread and merges the one incoming message into it. There are three cases:

```ts
// apps/api/src/services/chat.ts
if (request.trigger === 'regenerate-message') {
  const at = stored.findIndex((m) => m.id === request.messageId);
  if (at <= 0) throw new HttpError(400, 'invalid_message', 'There is no reply to regenerate');
  await truncateFrom(threadId, request.messageId!);
  merged = stored.slice(0, at);
} else {
  const at = stored.findIndex((m) => m.id === (request.message as { id?: string } | undefined)?.id);
  merged = at === -1 ? [...stored, request.message] : [...stored.slice(0, at), request.message];
}
```

| Incoming | Effect on history |
| --- | --- |
| A message with a new id | Appended |
| A message whose id is already stored | Replaces the stored copy. This is an assistant message coming back with a tool output or an approval added by the browser |
| `regenerate-message` with a `messageId` | The thread is cut back to just before that reply |

The merged array is then validated as a whole:

```ts
// apps/api/src/services/chat.ts
return await validateUIMessages<ZueslyUIMessage>({
  messages: merged,
  tools: validationTools,
  dataSchemas: dataPartSchemas,
  metadataSchema: messageMetadataSchema.optional(),
});
```

`validateUIMessages` checks three things beyond the basic message shape (`07-reference/01-ai-sdk-core/32-validate-ui-messages.mdx`): metadata against `metadataSchema`, each `data-*` part against its entry in `dataSchemas`, and each tool part against the input and output schemas of the matching tool. The reference adds that validation "stops at the first invalid element" and that the SDK imposes no count limit, so request size limits are the application's job.

It validates stored history and the incoming message together, on every request. That matters for two reasons:

- **The incoming message is untrusted.** In the replace case the browser sends back a whole assistant message. Validation is what stops it from carrying a tool part whose input or output does not match the tool's schema.
- **Stored history can go stale.** A schema changed after messages were written makes old rows invalid. The docs' example catches `TypeValidationError` and falls back to an empty history. Zuesly does not: any validation failure is logged and returned as a 400 (`invalid_message`). A thread whose stored rows no longer validate therefore cannot be continued until the rows are migrated. For a schema change, that means writing a migration for stored parts in the same change.

`validationTools` is the real tool set built once with a dummy environment. Only the schemas are read:

```ts
// apps/api/src/services/chat.ts
/** The shapes stored messages must still satisfy; `execute` is irrelevant to validation. */
const validationTools = createTools({ appId: '', mode: 'plan', onFileChange: () => {} });
```

### Message ids

The docs split ids by who creates them (`03-chatbot-message-persistence.mdx`, "Message IDs"):

- User message ids are generated by `useChat` on the client, before the request is sent. Keep them when storing.
- Assistant message ids are also generated on the client unless the server sends one in the stream. For persistence the server should send one.

For the server-sent id the docs give two options: `generateMessageId` on `toUIMessageStream`, or writing the `start` chunk yourself from `createUIMessageStream`. Zuesly uses the second, because it already owns the `start` chunk:

```ts
// apps/api/src/agent/run-agent.ts
writer.write({
  type: 'start',
  messageId: continues ? last.id : ulid(),
  messageMetadata: { runId: input.runId, model: label, startedAt: Date.now() },
});
```

`continues` is true when the last message in history is an assistant message, which is the tool-answer and approval case. The run then reuses that message's id, so the client extends the existing message instead of starting a new one, and the store overwrites the row in place. The integration test checks both halves: the second stream's `start` carries the first message's id, and the thread still holds two messages afterwards (`apps/api/test/chat.test.ts`, "pauses on askChoice and continues once the browser sends the answer").

Ids are ULIDs (`packages/contracts/src/ids.ts`), but ordering does not depend on them: `messages.seq` is a `bigserial`, and an upsert keeps the original `seq`, so a continued assistant message stays where it was in the thread.

### Saving: `onEnd`

The docs store messages in the `onEnd` callback of the UI message stream. Its options (`07-reference/02-ai-sdk-ui/40-create-ui-message-stream.mdx`) include `messages` (the full updated list), `responseMessage` (just the reply), `isContinuation`, `isAborted`, `isCancelled` and `outcome`. `onFinish` still exists there as a deprecated alias.

The stream should be given `originalMessages`. The reference: "If provided, persistence mode is assumed and a message ID is provided for the response message." It is also how the stream knows whether the reply continues the last message (`isContinuation`).

Zuesly passes `originalMessages: input.history` and saves the single `responseMessage`, not the whole array:

```ts
// apps/api/src/services/chat.ts
onEnd: async (result) => {
  status = result.status;
  if (result.responseMessage.parts.length > 0) await upsertMessage(thread.id, result.responseMessage);
},
```

```ts
// apps/api/src/services/messages.ts
await db
  .insert(schema.messages)
  .values(values)
  .onConflictDoUpdate({ target: schema.messages.id, set: { parts: values.parts, metadata: values.metadata } });
```

Saving one row per message, keyed by id, is what makes the continue case cheap: the reply to a tool answer has the same id, so it is an update of one row.

The message that triggered the run (the user's message, or the answered assistant message) is stored earlier, before generation starts, in `startRun`. If the run then fails, the user's message is still in the thread.

A stopped or failed run still saves whatever was produced, as long as the reply has at least one part. A run that produced nothing leaves no assistant row.

### `outcome` and how Zuesly maps it

`outcome` is the stream owner's declaration of how the operation ended. The reference is specific about what does and does not change it:

> The first outcome declared through `setOutcome` is retained, but a fatal execution, merge, error-handling, or downstream processing failure makes the final `onEnd` outcome `failed`. Individual `error` chunks do not change the outcome by themselves.

Zuesly's `execute` never calls `writer.setOutcome`, so on a normal end the outcome is `unknown`, and it is `failed` only when `execute` itself throws. By the quoted rule, a model error that arrives as an `error` chunk inside the forwarded stream leaves the outcome `unknown` too. So Zuesly keeps its own flag: the loop that forwards the model's chunks sets `modelFailed` when it writes an `error` chunk, and the mapping to a run status reads both:

```ts
// apps/api/src/agent/run-agent.ts
if (chunk.type === 'error') modelFailed = true;
// ...
onEnd: async ({ responseMessage, outcome, isAborted }) => {
  const status =
    isAborted || input.signal.aborted
      ? 'stopped'
      : modelFailed || outcome.status === 'failed'
        ? 'failed'
        : 'completed';
  await input.onEnd({ responseMessage, status });
},
```

`runs.status = 'failed'` therefore covers a model error as well as a throw, and the test "records a run whose model failed as failed" in `apps/api/test/editing.test.ts` holds it there with the mock's deliberate failure. Which real provider errors surface as a chunk and which as a throw was not exercised while writing this chapter; both paths end in `failed`.

### Client disconnects

With the plain recipe (`streamText` piped straight into the HTTP response), a client that goes away stops the generation. The docs explain the mechanism: `streamText` applies backpressure, so nothing is pulled from the provider unless something reads the response. Their fix is to read it on the server too:

```ts
// 04-ai-sdk-ui/03-chatbot-message-persistence.mdx
// consume the stream to ensure it runs to completion & triggers onEnd
// even when the client response is aborted:
result.consumeStream(); // no await
```

Zuesly gets the same guarantee structurally. Nothing in the HTTP response reads the model stream. A detached function does:

```ts
// apps/api/src/services/chat.ts
for await (const chunk of stream) await appendChunk(runId, chunk);
```

That loop is the only consumer of the agent's stream. It was started with `void produce(...).catch(...)` and holds no reference to the request, so a closed tab cannot apply backpressure to it or abort it. The HTTP response reads something else entirely: the run log.

## Part 2: resume

### What `useChat` does

The client side is one option. From the `useChat` reference:

> `resume`: Whether to automatically resume an ongoing chat generation stream on mount and after the page becomes visible again following a network disconnect. Defaults to false.

With `resume: true`, `useChat` makes a GET request on mount. `04-ai-sdk-ui/03-chatbot-resume-streams.mdx`:

> When you enable `resume`, the `useChat` hook makes a `GET` request to `/api/chat/[id]/stream` on mount to check for and resume any active streams.

The endpoint answers 204 when nothing is active, or a UI message stream when something is. The URL can be changed with `prepareReconnectToStreamRequest` on the transport. There is also a `resumeStream()` function returned by the hook for reconnecting by hand.

The server's stream is treated as a full replay unless told otherwise:

> `DefaultChatTransport` treats resumed streams as full replays by default [...]. On the first `start` chunk, the client resets the interrupted response and rebuilds it from the replay. This prevents duplicate text, reasoning, and step parts after a network disconnect.

An endpoint that sends only the remaining chunks sets `resumeStreamIsReplay: false`. The docs add a caveat: continuing a half-finished text part needs the same in-memory chat instance, so "use a full replay for reloads".

### The documented server recipe

The docs build the server side on the `resumable-stream` package and Redis. The moving parts:

1. The POST handler passes `consumeSseStream` to `createUIMessageStreamResponse`. That callback is given the outgoing SSE stream.
2. Inside it, `createResumableStreamContext({ waitUntil: after }).createNewResumableStream(streamId, () => stream)` registers the stream under a generated id.
3. The chat record stores that id as `activeStreamId`.
4. The GET handler reads `activeStreamId`. Null means 204. Otherwise it returns `resumeExistingStream(activeStreamId)` with `UI_MESSAGE_STREAM_HEADERS`.
5. `onEnd` sets `activeStreamId` back to null.

How the package replays is described in the `resumable-stream` package's own README: the first invocation for a stream id becomes the producer; the producer "will always complete the stream, even if the reader of the original stream goes away"; a later consumer publishes a request over Redis pub/sub and the producer "starts publishing the buffered messages and then publishes additional chunks". The README states the design goal as minimal Redis use when nobody resumes: "a single `INCR` and `SUBSCRIBE` per stream".

So in that design the chunks already sent live in the producer's memory, and Redis is the channel a second reader uses to ask for them.

### What Zuesly does instead

Zuesly does not depend on `resumable-stream`: it is not in `apps/api/package.json`. The resume path is Zuesly's own code, in three files:

| File | Role |
| --- | --- |
| `apps/api/src/services/run-log.ts` | The run log: append, tail, cancel signalling |
| `apps/api/src/http/sse.ts` | Turns a tail of the log into an SSE response |
| `apps/api/src/services/chat.ts` | Starts runs, produces into the log, finalizes |

Every chunk of a run is appended to a Redis Stream, and each append also publishes a tick so readers wake up:

```ts
// apps/api/src/services/run-log.ts
export async function appendChunk(runId: string, chunk: unknown): Promise<void> {
  const key = keys.runStream(runId);
  await redis
    .multi()
    .xadd(key, '*', 'c', JSON.stringify(chunk), 'at', Date.now())
    .expire(key, TTL.runStreamSec)
    .publish(TICK, runId)
    .exec();
}
```

A reader starts at the beginning of the stream, emits everything there, then waits for ticks:

```ts
// apps/api/src/services/run-log.ts
const entries = (await redis.xrange(key, `(${cursor}`, '+', 'COUNT', 500)) as Entry[];
for (const [id, fields] of entries) {
  cursor = id;
  if (field(fields, END_FIELD)) return;
  const json = field(fields, 'c');
  if (json) yield { type: 'chunk', json };
}
```

The decisive design choice is that the POST response and the resume response are the same function. The request that starts a run does not get a privileged pipe to the model. It gets a tail of the log, like any later reader:

```ts
// apps/api/src/routes/chat.ts
chatRoutes.post('/chat', async (c) => {
  // ...
  const runId = await startRun({ thread, app, userId, request });
  return runStreamResponse(runId);
});

chatRoutes.get('/chat/:threadId/stream', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  const runId = await resumableRun(thread);
  return runId ? runStreamResponse(runId) : c.body(null, 204);
});
```

The GET route is the path `useChat` requests by default (`/api/chat/[id]/stream`), it answers 204 when idle, and because the tail starts from entry zero the response begins with the run's `start` chunk: a full replay, which is what `DefaultChatTransport` assumes by default. No transport option is needed for resume to work against this API. A test covers the idle case (`apps/api/test/chat.test.ts`, "answers 204 on the resume endpoint when nothing is generating").

`runStreamResponse` writes the SSE framing by hand and uses the SDK's header constant, so the response is a UI message stream as far as the client can tell:

```ts
// apps/api/src/http/sse.ts
return new Response(body, {
  headers: { ...UI_MESSAGE_STREAM_HEADERS, 'x-zuesly-run-id': runId, 'x-accel-buffering': 'no' },
});
```

The docs' `activeStreamId` is Zuesly's `threads.activeRunId`, set when the run starts and cleared in `finalize`.

### Side by side

![Two ways to make a stream resumable](images/resume-comparison.svg)

| Concern | Documented recipe (`resumable-stream`) | Zuesly (Redis Streams run log) |
| --- | --- | --- |
| Where sent chunks are kept | Buffered by the producer; replayed to late readers over pub/sub (package README) | In a Redis Stream, one entry per chunk |
| Who can serve a resume | Any instance, but it needs the producer alive to send the buffer | Any replica, reading Redis directly |
| First reader vs later readers | First reader holds the original stream; later ones go through pub/sub | No difference: every reader tails the log |
| Replay shape | Full replay by default | Full replay, always from entry zero |
| Active-stream pointer | `activeStreamId` on the chat | `threads.activeRunId` |
| Idle answer | 204 | 204 |
| Keeping generation alive after disconnect | The producer completes the stream regardless of readers; `waitUntil: after` keeps the function alive | A detached `produce` loop is the only consumer of the model stream |
| Redis cost when nobody resumes | Small by design ("a single `INCR` and `SUBSCRIBE` per stream") | Every chunk is written to Redis whether or not anyone resumes |
| After the run ends | Stream expires from Redis after a configurable time | Log is copied to `runs.chunks` in Postgres, then expires from Redis |
| Explicit stop | Application-defined stop endpoint | `POST /api/chat/:threadId/stop`, cancel over pub/sub |

Zuesly pays for its design on the common path: a multi-command Redis transaction per chunk, and the full stream held in Redis for its TTL. What it buys:

- **Resume does not depend on the producing process's memory.** The replay comes from Redis, so a reader on any replica gets the chunks already written. (A run whose producer died does not continue; `resumableRun` detects that and closes it out. The architecture chapter covers the lock that detection relies on and its limits.)
- **One code path.** The first response is exercised exactly as a resume is, on every request, so resume cannot silently rot.
- **A recording.** `finalize` copies the log into Postgres, and the stream inspector replays a finished run chunk for chunk. A test asserts the recording equals what the live client saw (`apps/api/test/chat.test.ts`, "records the run so a finished stream can be replayed chunk for chunk").

The recipe in the docs is the better fit when the deployment is serverless functions and Redis traffic should stay minimal. Zuesly runs a long-lived Node process and wants the recording anyway.

### Stop is not disconnect

Once generation survives a disconnect, the client's `stop()` no longer stops anything. The docs are direct about it (`03-chatbot-resume-streams.mdx`):

> In a resumable stream setup, client-side aborts are treated as disconnects. Closing a tab, refreshing the page, or calling `stop()` only closes the current HTTP connection and should not cancel the underlying generation. To let users stop generation, add a dedicated stop endpoint that persists the partial response, cancels the active work, and clears the active stream.

The bundled docs are not consistent on this point. `06-advanced/02-stopping-streams.mdx` says "Stream abort functionality is not compatible with stream resumption [...] Choose either abort or resume functionality, but not both", while the resume guide and `09-troubleshooting/15-abort-breaks-resumable-streams.mdx` describe how to have both with a stop endpoint. The second reading is the one that matches how the pieces work, and it is the one Zuesly implements. The stopping-streams page also still refers to `toUIMessageStreamResponse`, which the v7 migration guide lists among the deprecated `streamText` result helpers. The migration guide's own v7 example for `toUIMessageStream` passes `onFinish`, where the guides and the reference use `onEnd` and call `onFinish` a deprecated alias.

In Zuesly, a closed connection reaches only the tail:

```ts
// apps/api/src/http/sse.ts
cancel() {
  abort.abort();
},
```

That `AbortController` belongs to the response. It ends the `tailRun` generator and nothing else. The model call has a different signal, owned by `produce`, and only a cancel message aborts it:

```ts
// apps/api/src/services/chat.ts
const abort = new AbortController();
const stopListening = onCancel(runId, () => abort.abort());
```

The stop route publishes that message on a Redis channel every api process subscribes to, so it reaches the producer whichever replica received the request:

```ts
// apps/api/src/services/run-log.ts
export async function requestCancel(runId: string): Promise<void> {
  await redis.publish(CANCEL, runId);
}
```

The docs' stop endpoint has four duties. How Zuesly meets each:

| Documented duty | Zuesly |
| --- | --- |
| Load the chat and read its active stream id | `stopRun` reads `thread.activeRunId` |
| Persist the partial assistant message, sent by the client | Not sent by the client. The server already has it: aborting ends the stream, `onEnd` fires with the partial `responseMessage`, and it is saved with status `stopped` |
| Cancel the work producing the stream | Pub/sub cancel aborts the signal passed to `streamText` as `abortSignal` |
| Clear the active stream reference only if it still points at the same stream | `finalize` updates `threads` with `where activeRunId = runId` |

Persisting on the server avoids the hazard the docs warn about for client snapshots ("Avoid overwriting a newer server-written message with an older client snapshot"): there is only one writer.

Two more instructions from the docs apply to whoever writes the client: do not call the stop endpoint from unmount or route cleanup, and do not auto-reconnect right after a stop. On the second, note that Zuesly's stop route returns as soon as the cancel is published. The run is finalized a moment later by the producer. A GET to the resume endpoint in that window still finds the lock held and returns a tail, which ends when the producer writes the end marker.

### What a resuming client sees

Putting the two halves together, for a tab reloaded mid-run:

1. The page loads the thread (`GET /api/threads/:threadId`), which returns stored messages. The reply in progress is not among them yet: `onEnd` has not fired. The user's message is.
2. `useChat` mounts with those messages and `resume: true`, and requests `GET /api/chat/:threadId/stream`.
3. The tail replays the run from its `start` chunk. The client builds the assistant message from scratch and catches up to live.
4. Transient data parts replay too, so `onData` fires for each one already sent (see [05-data-parts-and-metadata.md](05-data-parts-and-metadata.md)).
5. When the producer finishes, the tail sees the end marker, sends `[DONE]`, and closes. The stored thread now has the reply.

For a continued assistant message (after a tool answer), step 1 does return the earlier version of that message, and the replay's `start` carries the same id. The docs describe the client behaviour for that case as resetting the interrupted response and rebuilding from the replay; how that interacts with parts stored before the continuation is something to verify in the browser when the Zuesly client exists. `docs/architecture/05-frontend.md` will cover the real client.

## Checklist

For a chat endpoint built on this SDK that should survive reloads:

- Store `UIMessage` rows in a key-order-preserving column.
- Accept only the last message; rebuild history from the store; validate the merged array with `validateUIMessages` and the same tool, data and metadata schemas the stream writes with.
- Send the assistant message id from the server in `start`.
- Save in `onEnd`, and make sure something other than the HTTP response consumes the stream.
- Keep a pointer from the chat to its active stream; answer the resume GET with 204 or a full replay.
- Give stop its own endpoint and its own abort signal.
