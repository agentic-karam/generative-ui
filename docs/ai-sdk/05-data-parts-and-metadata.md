# 05. Data parts and message metadata

A UI message stream can carry more than what the model wrote. The SDK gives the server two extra channels into the same assistant message:

- **Data parts**: typed, application-defined parts (`data-<name>`) that sit in `message.parts` beside text and tool parts, or are sent once and dropped.
- **Message metadata**: one object per message (`message.metadata`), filled in over the life of the stream.

Zuesly uses both. This chapter covers what the SDK documents about each, then walks through every place Zuesly writes one.

Doc paths below are relative to `apps/api/node_modules/ai/docs/`.

## The typed message

Both channels are typed through the three generics of `UIMessage`. Zuesly's message type is declared once, in contracts, so the api and the web app cannot disagree about it:

```ts
// packages/contracts/src/messages.ts
export type ZueslyUIMessage = UIMessage<MessageMetadata, ZueslyDataParts, ZueslyUITools>;
export type ZueslyUIMessageChunk = UIMessageChunk<MessageMetadata, ZueslyDataParts>;
```

The first generic is the metadata shape, the second maps data part names to their payloads, the third maps tool names to input and output types (see [04-tools-and-generative-ui.md](04-tools-and-generative-ui.md)).

The data part map is derived from zod schemas, so the same object serves as a runtime validator and as the type:

```ts
// packages/contracts/src/messages.ts
export const dataPartSchemas = {
  'agent-phase': z.object({ phase: agentPhaseSchema, label: z.string().optional() }),
  'preview-refresh': z.object({ reason: z.string() }),
  'file-change': z.object({
    path: z.string(),
    op: z.enum(['create', 'update', 'delete']),
    bytes: z.number(),
  }),
  version: z.object({
    versionId: z.string(),
    number: z.number(),
    label: z.string(),
    fileCount: z.number(),
  }),
};
```

The keys are written without the `data-` prefix. On the wire and in `message.parts` the part type is `data-agent-phase`, `data-file-change` and so on. The docs show the same convention (`04-ai-sdk-ui/20-streaming-data.mdx` declares `weather` and writes `data-weather`).

## Persistent and transient data parts

![Persistent and transient data parts](images/persistent-vs-transient.svg)

A data chunk has a type, a `data` payload, and two optional fields that decide what happens to it on the client:

| Field | Effect |
| --- | --- |
| `id` | Makes the part addressable. A later chunk with the same type and id replaces the earlier part instead of appending a new one |
| `transient: true` | The chunk is delivered to `onData` and is never added to `message.parts` |

From `04-ai-sdk-ui/20-streaming-data.mdx`:

> Transient parts are sent to the client but not added to the message history. They are only accessible via the `onData` useChat handler

and

> When you write to a data part with the same ID, the client automatically reconciles and updates that part.

The stream protocol page (`04-ai-sdk-ui/50-stream-protocol.mdx`, "Data Parts") shows only `type` and `data` in its example frame and does not mention `id` or `transient`. The streaming-data guide is the page that documents them.

### What Zuesly sends

Zuesly writes its data parts from one place, `apps/api/src/agent/run-agent.ts`, through the `writer` that `createUIMessageStream` hands to `execute`.

| Part | Transient | Id | Purpose |
| --- | --- | --- | --- |
| `data-agent-phase` | yes | none | Status line: thinking, streaming, tooling, saving, done |
| `data-preview-refresh` | yes | none | Tells the editor to reload the preview iframe |
| `data-file-change` | no | `file:<path>` | One row per file the run touched |
| `data-version` | no | `version:<id>` | The version snapshot the run created |

The transient parts are signals: they mean something at the moment they arrive and nothing afterwards. A reloaded chat should not replay "tooling" from an hour ago, and it should not refresh the preview once for every file written in history.

```ts
// apps/api/src/agent/run-agent.ts
const phase = (value: 'thinking' | 'streaming' | 'tooling' | 'saving' | 'done') =>
  writer.write({ type: 'data-agent-phase', data: { phase: value }, transient: true });
```

The persistent parts are facts about the reply that the transcript should still show after a reload.

```ts
// apps/api/src/agent/run-agent.ts
onFileChange: (change) => {
  changes.set(change.path, change);
  writer.write({ type: 'data-file-change', id: `file:${change.path}`, data: change });
  writer.write({ type: 'data-preview-refresh', data: { reason: change.path }, transient: true });
},
```

The id `file:<path>` is where reconciliation earns its place. If the agent writes `index.html` twice in one run, the second `data-file-change` has the same id, so the client replaces the first part. The message ends with one row per file, holding the latest operation and size, rather than one row per write.

`data-version` is written once per run, after the model has finished, and only if a file changed and the run was not stopped:

```ts
// apps/api/src/agent/run-agent.ts
if (changes.size > 0 && !input.signal.aborted) {
  phase('saving');
  const version = await files.snapshotVersion(input.appId, input.userId, 'ai', summarize([...changes.values()]));
  writer.write({
    type: 'data-version',
    id: `version:${version.id}`,
    data: { versionId: version.id, number: version.number, label: version.label, fileCount: version.fileCount },
  });
}
```

### Transient parts are not stored, and a test holds that

Transient chunks are skipped when the SDK assembles the response message, on the server as well as the client. The message that `onEnd` receives as `responseMessage` therefore has no `data-agent-phase` part, and that is the message Zuesly stores. The integration test asserts it against the stored row:

```ts
// apps/api/test/chat.test.ts
expect(stored.messages[1]!.parts.some((p) => p.type === 'tool-writeFile')).toBe(true);
expect(stored.messages[1]!.parts.some((p) => p.type === 'data-agent-phase')).toBe(false);
```

Transient chunks are still chunks, though. They are in the Redis run log and in the `runs.chunks` copy, because the log records the wire and not the message. That has one consequence worth knowing: a client that resumes a run replays the log from the start (see [06-persistence-and-resume.md](06-persistence-and-resume.md)), so `onData` fires again for every transient chunk already sent. A handler for `data-preview-refresh` has to tolerate a burst of them on reconnect.

### Reading data parts on the client

The Zuesly chat client is not written yet; `docs/architecture/05-frontend.md` will describe the real one. What the SDK documents:

- Persistent parts are read from `message.parts` and narrowed by `part.type`. With `useChat<ZueslyUIMessage>`, `part.data` is typed from `ZueslyDataParts`.
- `onData` receives every data part as it arrives, persistent and transient. It is the only place a transient part can be seen.
- `useChat` accepts `dataPartSchemas` ("Schemas for validating data parts in messages", `07-reference/02-ai-sdk-ui/01-use-chat.mdx`). Zuesly exports `dataPartSchemas` from contracts in the shape that option takes.

A sketch of how that fits Zuesly's parts (not existing code):

```tsx
// sketch
const chat = useChat<ZueslyUIMessage>({
  dataPartSchemas,
  onData: (part) => {
    if (part.type === 'data-agent-phase') setPhase(part.data.phase);
    if (part.type === 'data-preview-refresh') reloadPreview();
  },
});
```

One inconsistency in the bundled docs: the client examples in `04-ai-sdk-ui/20-streaming-data.mdx` pass `api: '/api/chat'` straight to `useChat`. Every other page, and the `useChat` reference, configures the endpoint on a transport (`new DefaultChatTransport({ api })`). Follow the reference. The server example on the same page also uses `await` inside an `execute` that is not declared `async`.

## Message metadata

Metadata describes the message as a whole. `04-ai-sdk-ui/25-message-metadata.mdx` lists what it is for: timestamps, model information, token usage, performance metrics, finish reason. It is not a part, has no id, and there is one object per message.

### Three chunks can carry it

Metadata travels on `start`, on a standalone `message-metadata` chunk, and on `finish`. The client merges them. From `04-ai-sdk-ui/50-stream-protocol.mdx`:

> Metadata from `start`, `message-metadata`, and `finish` parts is merged into `message.metadata` on the client instead of replacing it. If you pass a `messageMetadataSchema` to `useChat`, the merged metadata is validated against it.

That merge is why every field in Zuesly's metadata schema is optional: the object is valid at every point in the stream, with whatever subset has arrived.

```ts
// packages/contracts/src/messages.ts
export const messageMetadataSchema = z.object({
  runId: z.string().optional(),
  model: z.string().optional(),
  startedAt: z.number().optional(),
  firstTokenAt: z.number().optional(),
  finishedAt: z.number().optional(),
  finishReason: z.string().optional(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  steps: z.number().optional(),
});
```

### Two ways to send it

The documented route is the `messageMetadata` callback of `toUIMessageStream`, which is called per stream part and returns the metadata to attach:

```ts
// 04-ai-sdk-ui/25-message-metadata.mdx
messageMetadata: ({ part }) => {
  if (part.type === 'start') {
    return { createdAt: Date.now(), model: 'your-model-id' };
  }
  if (part.type === 'finish') {
    return { totalTokens: part.totalUsage.totalTokens };
  }
},
```

Zuesly does not use that callback. Its outer `createUIMessageStream` owns `start` and `finish` (the inner `toUIMessageStream` runs with `sendStart: false, sendFinish: false`), so it writes the metadata on those chunks itself and adds one `message-metadata` chunk in between:

| When | Chunk | Fields |
| --- | --- | --- |
| Before the model is called | `start` | `runId`, `model`, `startedAt` |
| First text, reasoning or tool-input chunk | `message-metadata` | `firstTokenAt` |
| After the model and the version snapshot | `finish` | `finishedAt`, `finishReason`, `steps`, token counts |

```ts
// apps/api/src/agent/run-agent.ts
writer.write({
  type: 'start',
  messageId: continues ? last.id : ulid(),
  messageMetadata: { runId: input.runId, model: label, startedAt: Date.now() },
});
```

```ts
// apps/api/src/agent/run-agent.ts
if (!sawFirstToken && TEXT_CHUNKS.has(chunk.type)) {
  sawFirstToken = true;
  metadata({ firstTokenAt: Date.now() });
  phase('streaming');
}
```

Writing the chunks by hand costs a few lines and buys two things. `steps` is counted by Zuesly from the `start-step` chunks it forwards, and `finishedAt` is taken after the version snapshot, so it measures the whole run and not just the model call. Neither is available inside a per-part callback of the inner stream.

The token counts come from `result.usage`. In v7 that total covers every step of the call (`08-migration-guides/23-migration-guide-7-0.mdx`, "`generateText` and `streamText` `usage` Now Includes All Steps"), so a run with several tool round trips reports the sum.

### Metadata and data parts are stored with the message

`onEnd` hands back a `responseMessage` whose `metadata` is the merged object and whose `parts` include the persistent data parts. Zuesly stores both columns as written:

```ts
// apps/api/src/services/messages.ts
const values = { id: message.id, threadId, role: message.role, parts: message.parts as unknown[], metadata: message.metadata ?? null };
```

On the way back in, stored messages are validated against the same schemas before the model sees them (`dataSchemas: dataPartSchemas`, `metadataSchema: messageMetadataSchema.optional()` in `apps/api/src/services/chat.ts`). A data part whose shape has drifted from its schema fails that check; chapter 06 covers what happens then.

## Choosing between the two

| Question | Use |
| --- | --- |
| Is there exactly one value per message, describing the message? | Metadata |
| Can there be several, or does it have a position in the reply? | Data part |
| Should it be gone after it is shown once? | Transient data part |
| Will it be rewritten as the run progresses? | Data part with an `id` |

Zuesly's split follows that table. `runId`, timings and token counts are one-per-message facts: metadata. File changes and the version are content of the reply, several per message, shown in the transcript: persistent parts. Phase and preview refresh are momentary: transient parts.

One alternative was available for the phase indicator: a persistent `data-agent-phase` part with a fixed id, reconciled on each change. That would leave a final `done` part in every stored message and in every prompt-side validation, for no reader. Transient is the better fit.

## Data parts and the model

Data parts are for the UI. `convertToModelMessages` does not turn them into prompt content unless asked to. Its reference page (`07-reference/02-ai-sdk-ui/31-convert-to-model-messages.mdx`) says "By default, data parts in user messages are filtered out during conversion" and documents a `convertDataPart` callback for including them. The page speaks only of user messages; it does not say how data parts in assistant messages are treated. Zuesly's data parts are all in assistant messages, and it passes no `convertDataPart`:

```ts
// apps/api/src/agent/run-agent.ts
messages: await convertToModelMessages(input.history, { tools }),
```

Zuesly's design does not depend on them reaching the model either way: the model learns which files exist from the file list in its instructions and from tool results, not from data parts.
