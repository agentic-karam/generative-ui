# 02 Streaming and resume

A **run** is one agent turn: from the request that triggers it to the stored assistant message. This chapter follows a run from start to finish, then covers the three things that can happen to it on the way: the client reconnects, the owner stops it, or the process producing it dies.

![Sequence of one run: start inside the request, generate and tail as two independent loops, finalize in the producer](images/run-sequence.svg)

## The moving parts

| Thing | Where | Lifetime |
| --- | --- | --- |
| Thread lock `zuesly:thread:<threadId>:lock` | Redis string, value = run id | Until released, or 10 minutes |
| Run stream `zuesly:run:<runId>:chunks` | Redis Stream, one entry per chunk | 1 hour after the last append |
| Channels `zuesly:run-tick`, `zuesly:run-cancel` | Redis pub/sub, message = run id | Not stored |
| `runs` row | Postgres | Permanent; gets the whole chunk log when the run ends |
| `threads.active_run_id` | Postgres | Set at start, cleared at finalize |

The key names and TTLs are all in `apps/api/src/lib/redis.ts`, so no call site invents one.

## 1. Start: inside the request

```ts
// apps/api/src/routes/chat.ts
chatRoutes.post('/chat', async (c) => {
  const userId = c.get('userId');
  const request = await body(c, chatRequestSchema);
  const { thread, app } = await requireThread(request.id, userId, 'editor');
  await enforceRateLimit('chat', userId, 30, 60);
  const runId = await startRun({ thread, app, userId, request });
  return runStreamResponse(runId);
});
```

The body is not the whole conversation. It is the thread id, a trigger, and at most one message:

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

The server owns the history. A client that sent all messages could rewrite earlier turns, and the request would grow with the thread. The AI SDK side of this (how `useChat` is told to send only the last message, and where the bundled guide names these triggers differently from the SDK's types) is in [../ai-sdk/03-usechat-and-transport.md](../ai-sdk/03-usechat-and-transport.md).

`startRun` then does five things in order, all before the response begins.

**Take the lock.** One generating run per thread:

```ts
// apps/api/src/services/run-lock.ts
return (await redis.set(keys.threadLock(threadId), runId, 'EX', TTL.threadLockSec, 'NX')) === 'OK';
```

`NX` makes the write succeed only if no run holds the thread. A second request gets `409 run_in_progress`. The value is the run id, and release is a script that deletes the key only if it still holds that id, so a run can never release a lock that a later run took.

**Build the history.** `buildHistory` loads the stored messages and merges the incoming one by id:

```ts
// apps/api/src/services/chat.ts
const at = stored.findIndex((m) => m.id === (request.message as { id?: string } | undefined)?.id);
dropFrom = at === -1 ? undefined : stored[at + 1]?.id;
merged = at === -1 ? [...closeOpenToolCalls(stored), request.message] : [...stored.slice(0, at), request.message];
```

An unknown id is a new message and is appended. If the last stored assistant message still has a tool call waiting on the owner (an unanswered question or approval), `closeOpenToolCalls` first closes that call as `output-error`, because a tool call with no result makes the next model call throw. A known id is an assistant message coming back with a tool answer or an approval: it replaces the stored copy, and anything stored after it is dropped. A regenerate cuts the thread back to just before the reply being redone; with no `messageId` that is the last assistant reply.

Nothing is deleted yet. `dropFrom` only names the first row to go.

**Validate it.** The merged list, including the rows that came from the database, goes through the SDK's validator with Zuesly's tool, data-part and metadata schemas:

```ts
// apps/api/src/services/chat.ts
const history = await validateUIMessages<ZueslyUIMessage>({
  messages: merged,
  tools: validationTools,
  dataSchemas: dataPartSchemas,
  metadataSchema: messageMetadataSchema.optional(),
});
if (dropFrom) await truncateFrom(threadId, dropFrom);
return history;
```

A failure is a 400, and because rows are deleted (`truncateFrom` in `apps/api/src/services/messages.ts`) only after validation passes, a refused request leaves the thread whole. Stored messages are validated too because their shape was fixed by an older version of the code; see [../ai-sdk/06-persistence-and-resume.md](../ai-sdk/06-persistence-and-resume.md).

**Store the trigger and the run row.** The triggering message is upserted (with the assistant message before it, when a user message follows one, so a closed tool call is stored). The upsert only replaces a row in the same thread: message ids come from the client, and an id that belongs to another thread is refused with a 400. A `runs` row is inserted with status `running`, and the thread gets `active_run_id`. The first user message also becomes the thread title.

**Detach the producer.**

```ts
// apps/api/src/services/chat.ts
void produce({ ...input, runId, history }).catch((error) => {
  logger.error({ err: error, runId }, 'run could not be closed out');
});
return runId;
```

If anything before this line throws, the `catch` releases the lock and the error becomes the HTTP response. After it, errors belong to the run, not to the request.

## 2. Generate: the producer appends

`produce` iterates the agent's UI message stream (chapter [04](04-agent-and-tools.md)) and writes each chunk to Redis:

```ts
// apps/api/src/services/chat.ts
for await (const chunk of stream) await appendChunk(runId, chunk);
```

```ts
// apps/api/src/services/run-log.ts
await redis
  .multi()
  .xadd(key, '*', 'c', JSON.stringify(chunk), 'at', Date.now())
  .expire(key, TTL.runStreamSec)
  .publish(TICK, runId)
  .exec();
```

One `MULTI` per chunk does three things: appends the chunk with the time the server emitted it, pushes the stream's expiry out, and publishes a tick so readers wake up. The `await` in the loop is the backpressure: the producer does not pull the next chunk from the model until Redis has taken the last one.

The stream is the single source of truth for a live run. Nothing is held only in the producer's memory, which is what makes the next section possible.

## 3. Tail: replay from the start, then follow

The HTTP response is a reader of that stream and nothing more:

```ts
// apps/api/src/http/sse.ts
for await (const event of tailRun(runId, abort.signal)) {
  controller.enqueue(encoder.encode(event.type === 'chunk' ? `data: ${event.json}\n\n` : ': keepalive\n\n'));
}
if (!abort.signal.aborted) controller.enqueue(encoder.encode('data: [DONE]\n\n'));
```

Each stored chunk is already the JSON the AI SDK's client expects, so the handler frames it as `data: <json>` and adds the SDK's own headers (`UI_MESSAGE_STREAM_HEADERS`) plus `x-zuesly-run-id`. The frame format is in [../ai-sdk/02-wire-protocol.md](../ai-sdk/02-wire-protocol.md).

`tailRun` is a loop with a cursor:

```ts
// apps/api/src/services/run-log.ts
let cursor = '0';
// ...
const entries = (await redis.xrange(key, `(${cursor}`, '+', 'COUNT', 500)) as Entry[];
for (const [id, fields] of entries) {
  cursor = id;
  if (field(fields, END_FIELD)) return;
  const json = field(fields, 'c');
  if (json) yield { type: 'chunk', json };
}
if (entries.length > 0 || ticked) continue;
```

It reads everything after the cursor. If there was something, it reads again at once. `ticked` is a flag the tick listener sets and the loop clears before each read: a tick that lands while the read is in flight has no waiter to wake, so the loop reads again instead of sleeping on it. If there was nothing and no tick, it sleeps until a tick for this run arrives or 15 seconds pass. On the timeout it checks that the stream key still exists (if not, the run is gone and the tail ends) and emits an SSE comment, `: keepalive`, so idle proxies keep the connection open. A dedicated `end` entry tells every reader the run is over.

The cursor starts at `0` for every reader. A reader that arrives late gets the whole run so far in its first read, then continues live. There is no "current position" stored on the server per client.

### Why pub/sub and not `XREAD BLOCK`

Redis has a blocking read for streams, and it is the usual way to follow one. It occupies a connection for as long as it blocks, so a process with a thousand open tails would need a thousand Redis connections. Zuesly instead keeps one subscriber connection per process and fans ticks out in memory:

```ts
// apps/api/src/services/run-log.ts
subscriber = createBlockingRedis();
void subscriber.subscribe(TICK, CANCEL);
subscriber.on('message', (channel, runId) => {
  local.emit(`${channel === TICK ? 'tick' : 'cancel'}:${runId}`);
});
```

A process therefore holds two Redis connections however many streams it serves: one for commands, one for the subscription. The tick carries no data. It only says "read again", so a tick that never arrives (a dropped pub/sub message) costs latency, not correctness: the 15-second timeout re-reads anyway.

## 4. Finalize: the producer closes the run

When the agent's stream ends, two things happen in the producer.

First, the stream's own `onEnd` hands back the assembled assistant message, and it is upserted:

```ts
// apps/api/src/services/chat.ts
onEnd: async (result) => {
  status = result.status;
  if (result.responseMessage.parts.length > 0) await upsertMessage(thread.id, result.responseMessage);
},
```

Then `finalize` runs in a `finally`, whatever happened:

```ts
// apps/api/src/services/chat.ts
try {
  const chunks = await readRecordedChunks(runId).catch(() => []);
  await db.update(schema.runs).set({ status, error, chunks, chunkCount: chunks.length, finishedAt: new Date() })
    .where(eq(schema.runs.id, runId));
  await db.update(schema.threads).set({ activeRunId: null, updatedAt: new Date() })
    .where(and(eq(schema.threads.id, threadId), eq(schema.threads.activeRunId, runId)));
} finally {
  await releaseThreadLock(threadId, runId).catch(() => {});
  await endRunLog(runId).catch(() => {});
}
```

It copies the whole chunk log out of Redis into `runs.chunks`, clears `active_run_id` only if it still names this run, releases the lock, and last writes the end marker (every tail sends `[DONE]` and closes). The order matters: a client that has seen the end of the stream can read the finished run or send the next message at once, without meeting a `running` row or a 409. The lock and the end marker sit in a `finally`, so a failed database write still frees the thread and closes the tails. The copy is what the stream inspector replays after the Redis key has expired: `GET /api/threads/:threadId/runs/:runId/chunks` returns each chunk with its sequence number and emission time. The integration test asserts that the replay equals the live stream chunk for chunk (`apps/api/test/chat.test.ts`, "records the run so a finished stream can be replayed").

A run ends in one of three states.

| Status | When |
| --- | --- |
| `completed` | The stream ended and was neither aborted nor failed |
| `stopped` | The cancel signal fired |
| `failed` | The producer threw, the model stream carried an `error` chunk, or the stream's `onEnd` reported the outcome `failed` |

The mapping is in `apps/api/src/agent/run-agent.ts`. It reads the `outcome` the SDK passes to `onEnd`, and the SDK reports `failed` only for a fatal failure of the stream itself: its reference says "Individual `error` chunks do not change the outcome by themselves" (`07-reference/02-ai-sdk-ui/40-create-ui-message-stream.mdx`). A model error that arrives as an `error` chunk therefore leaves the outcome `unknown`, so Zuesly does not rely on the outcome alone: the loop that forwards the model's chunks sets a flag when it sees an `error` chunk, and that flag makes the run `failed`. Chapter [04](04-agent-and-tools.md#errors) says more.

If the producer itself throws (Redis refusing an append, for instance), it appends one last `error` chunk so the client sees something, and records the error text on the run row.

## Resume: the same tail, started by a different request

![After a reload the first tail stops, the producer keeps appending, and the resume endpoint replays the stream from the first entry](images/resume-after-reload.svg)

```ts
// apps/api/src/routes/chat.ts
/** `useChat({ resume: true })` calls this on mount: 204 when idle, otherwise a replay of the live run. */
chatRoutes.get('/chat/:threadId/stream', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  const runId = await resumableRun(thread);
  return runId ? runStreamResponse(runId) : c.body(null, 204);
});
```

The SDK's contract for a resume endpoint is: answer 204 when there is nothing to resume, otherwise answer with the stream. Zuesly's answer comes from two facts:

```ts
// apps/api/src/services/chat.ts
export async function resumableRun(thread: ThreadRow): Promise<string | null> {
  const runId = thread.activeRunId;
  if (!runId) return null;
  if ((await threadLockHolder(thread.id)) === runId) return runId;
  await finalize(thread.id, runId, 'failed', 'The run was interrupted');
  return null;
}
```

- No `active_run_id`: nothing is generating. 204.
- `active_run_id` set and the lock still holds that run id: the run is alive. The response is a fresh `tailRun` from cursor `0`, so the client receives the whole run so far and then the rest live.
- `active_run_id` set but the lock is gone or belongs to another run: the process that owned the run died. Nobody will ever write the end marker, so the reader closes the run as `failed` and answers 204.

A resuming client rebuilds the assistant message from the replay. The stored thread it loaded a moment earlier holds the user message but not the reply in progress, because the reply is only stored at `onEnd`. The integration test for the idle case is "answers 204 on the resume endpoint when nothing is generating".

Any replica can serve a resume. It needs the run id from Postgres and the stream from Redis, and neither is tied to the process that is producing.

## Stop: an explicit signal

```ts
// apps/api/src/routes/chat.ts
chatRoutes.post('/chat/:threadId/stop', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'), 'editor');
  await stopRun(thread);
  return c.json({ ok: true });
});
```

`stopRun` publishes the run id on `zuesly:run-cancel`. Every replica is subscribed; the one producing that run has a listener registered:

```ts
// apps/api/src/services/chat.ts
const abort = new AbortController();
const stopListening = onCancel(runId, () => abort.abort());
```

The abort signal goes into `streamText` as `abortSignal`. The model call is cancelled, the stream ends, `onEnd` stores whatever the assistant had produced so far, the run is recorded as `stopped`, and no version is snapshotted (chapter [04](04-agent-and-tools.md)). The stop request can land on any replica.

The stop route returns as soon as the message is published. It does not wait for the producer to finish closing the run.

## Why a client disconnect is not a stop

When the browser goes away, the `ReadableStream` behind the response is cancelled:

```ts
// apps/api/src/http/sse.ts
cancel() {
  abort.abort();
},
```

That `abort` belongs to the tail, not to the run. It ends one `tailRun` loop and removes one in-memory listener. The producer has no reference to any response and is not told.

This is deliberate. A reload, a laptop lid, a flaky train connection and a second tab all look like a disconnect. If any of them stopped the agent, resume would be pointless, since there would be nothing left to resume. The bundled SDK documentation describes the same conflict for its own resumable streams (`09-troubleshooting/15-abort-breaks-resumable-streams.mdx`) and reaches the same answer: when streams are resumable, stopping needs its own endpoint.

## What this design does not handle

These are facts about the code today. Chapter [07](07-scaling-to-10k-users.md) discusses each.

- **A dead producer blocks the thread until the lock expires.** The producer refreshes its lock every 60 seconds (`refreshThreadLock`, which extends the TTL only while the lock still names this run), so a live run of any length keeps it. A process that dies stops refreshing, and for up to 10 minutes after the last refresh new messages get 409 and a resume tails a stream that will never end, receiving keepalives.
- **A deploy stops the runs in flight.** On shutdown `apps/api/src/server.ts` aborts every run this process is producing and waits for each to be recorded (`drainRuns`), so the runs end as `stopped` with what they had written, not orphaned. They are not handed to another replica.
- **The whole log is copied in one statement.** A run that wrote large files carries their content in its chunks, twice (the streamed input and the final input), and all of it lands in one `json` column.
