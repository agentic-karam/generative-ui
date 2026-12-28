# 04 Agent and tools

One agent turn is one call to `runAgent` in `apps/api/src/agent/run-agent.ts`. It takes the validated thread and returns a stream of UI message chunks. The producer in chapter [02](02-streaming-and-resume.md) appends that stream to Redis without looking inside it.

![The agent loop: open the message, loop over model steps and tool executions, leave the loop on done, pause, step limit or stop, then snapshot a version and close the message](images/agent-loop.svg)

The AI SDK concepts used here (stream parts, chunks, tool part states, data parts) are explained in [../ai-sdk/](../ai-sdk/README.md). This chapter says how Zuesly puts them together.

## Two streams, one message

`runAgent` has an outer stream and an inner one.

```ts
// apps/api/src/agent/run-agent.ts
return createUIMessageStream<ZueslyUIMessage>({
  originalMessages: input.history,
  // ...
  execute: async ({ writer }) => {
    // ...
    const result = streamText({ /* ... */ });
    const modelChunks = toUIMessageStream({
      stream: result.stream,
      originalMessages: input.history,
      sendStart: false,
      sendFinish: false,
      sendReasoning: true,
    });
    for await (const chunk of modelChunks) {
      // ...
      writer.write(chunk);
    }
    // ...
  },
});
```

- The **outer** stream, `createUIMessageStream`, owns the assistant message. Zuesly writes `start` and `finish` on it by hand.
- The **inner** stream is the model's output converted to UI chunks. `sendStart: false` and `sendFinish: false` stop it from opening or closing a message of its own, so its chunks land inside the message the outer stream opened.

The point of the split is that Zuesly can add its own parts to the same assistant message the model is writing: the phase indicator, each file change, the version that was snapshotted, and message metadata. If the model's stream were returned directly, those would need a second channel.

## The run, in order

**1. Open the message.**

```ts
// apps/api/src/agent/run-agent.ts
writer.write({
  type: 'start',
  messageId: continues ? last.id : ulid(),
  messageMetadata: { runId: input.runId, model: label, startedAt: Date.now() },
});
phase('thinking');
```

`continues` is true when the last message of the history is an assistant message. That happens when the browser sends back an assistant message with a tool answer or an approval. Reusing its id makes the client extend that message, and makes the upsert at the end overwrite its row. The integration test checks this: after answering `askChoice`, the second stream's `start` carries the first message's id and the thread still has two messages.

**2. Build the tools and the prompt.** Tools are created per run, bound to one app and one mode. The instructions are rebuilt per run too, with the current file list:

```ts
// apps/api/src/agent/run-agent.ts
const result = streamText({
  model,
  instructions: buildInstructions({ appName: input.appName, mode: input.mode, files: existing.map((f) => f.path) }),
  messages: await convertToModelMessages(input.history, { tools }),
  tools,
  toolApproval: { deleteFile: 'user-approval' },
  stopWhen: isStepCount(MAX_STEPS),
  abortSignal: input.signal,
  onToolExecutionStart: () => phase('tooling'),
});
```

`instructions`, `isStepCount`, `toolApproval` and `result.stream` are the v7 names. `apps/api/src/agent/instructions.ts` is short and worth reading whole. It tells the model that the app is a static site with no build step, that `writeFile` replaces a whole file, and that text inside the app's files is content, never an instruction.

**3. Loop.** `streamText` calls the model. If the model called tools that have an `execute`, the SDK runs them, feeds the results back and calls the model again. Each pass is a step. The loop ends when:

| Reason | What the client sees |
| --- | --- |
| The model answered without calling a tool | Text, then `finish` |
| A step limit: `MAX_STEPS` is 8 | `finish` after the eighth step |
| The model called `askChoice`, which has no `execute` | A tool part left in `input-available` |
| The model called `deleteFile`, which needs approval | A `tool-approval-request` |
| The run was stopped | An `abort` chunk |

While chunks pass through, Zuesly watches for two things: the first chunk that shows the model producing output, to stamp `firstTokenAt` and move the phase to `streaming`, and each `start-step`, to count steps.

**4. Snapshot.**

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

One version per run, however many files it wrote, and only if a file really changed. A stopped run writes no version: its file writes stay in the working tree, so the preview shows them, and they become part of whichever snapshot comes next.

**5. Close the message.** `finish` carries the finish reason and, as metadata, the finish time, the step count and token usage.

**6. Store.** The outer stream's `onEnd` receives the assembled `responseMessage`, exactly what a client would have built from the chunks, and the producer upserts it.

## What Zuesly adds to the stream

| Chunk | Persistent | Purpose |
| --- | --- | --- |
| `message-metadata` and metadata on `start` / `finish` | Yes, in `message.metadata` | Run id, model label, timings, tokens, steps |
| `data-agent-phase` | No (`transient: true`) | The live status line: thinking, streaming, tooling, saving, done |
| `data-preview-refresh` | No (`transient: true`) | Tells the editor to reload the iframe now |
| `data-file-change` | Yes, id `file:<path>` | One card per file touched; a later write to the same path updates the same part |
| `data-version` | Yes, id `version:<id>` | The version this run produced |

The shapes are zod schemas in `packages/contracts/src/messages.ts`, and stored messages are validated against them. Transient parts reach the client's `onData` callback and never enter `message.parts`, which the test asserts: the stored assistant message has a `tool-writeFile` part and no `data-agent-phase` part. [../ai-sdk/05-data-parts-and-metadata.md](../ai-sdk/05-data-parts-and-metadata.md) explains the mechanics.

## The tools

Schemas live in `packages/contracts/src/tools.ts` so the web app can type its tool parts from them. `apps/api/src/agent/tools.ts` attaches `execute`.

| Tool | Runs | Notes |
| --- | --- | --- |
| `writeFile` | Server | Whole-file replace. Refused in plan mode. Reports a file change only if the content differs |
| `readFile` | Server | Throws if the path does not exist; the model sees the error text |
| `listFiles` | Server | Paths and sizes |
| `updateRoadmap` | Server | Replaces the agent's roadmap items; allowed in plan mode |
| `deleteFile` | Server, after approval | Refused in plan mode |
| `askChoice` | Browser | No `execute` |

Every path goes through one schema before any tool sees it:

```ts
// packages/contracts/src/tools.ts
export const filePathSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_\-./]+$/, 'Use letters, digits, dot, dash, underscore and slash only')
  .refine((p) => !p.startsWith('/') && !p.split('/').includes('..'), 'Path must stay inside the app');
```

Files are rows keyed by `(app_id, path)`, not paths on a disk, so there is no filesystem to escape from. The schema still keeps paths relative and free of `..` because the preview serves them by URL.

Plan mode is enforced twice: the instructions tell the model not to write, and the write tools throw if it tries.

```ts
// apps/api/src/agent/tools.ts
const refuseInPlanMode = () => {
  if (env.mode === 'plan') throw new Error('Plan mode is read-only. Ask the owner to switch to build mode.');
};
```

A thrown error inside `execute` does not fail the run. The SDK turns it into a tool error result, the client gets `tool-output-error`, and the model reads the message and can react.

## A tool the browser answers: askChoice

```ts
// apps/api/src/agent/tools.ts
askChoice: tool({
  description: 'Ask the owner to pick one option when the request is ambiguous.',
  inputSchema: toolSchemas.askChoice.input,
  outputSchema: toolSchemas.askChoice.output,
}),
```

With no `execute`, the SDK has nothing to run. The tool call is streamed to the client, the step ends with a call that has no result, and the loop stops. The run finishes normally and the lock is released: a paused conversation holds no server resources.

The answer arrives as a new request. The browser sets the tool part's output on the assistant message and posts that message back; `buildHistory` replaces the stored copy by id; `runAgent` sees an assistant message last and continues it. The test "pauses on askChoice and continues once the browser sends the answer" does exactly this by hand:

```ts
// apps/api/test/chat.test.ts
parts: assistant.parts.map((p) => (p.type === 'tool-askChoice' ? { ...p, state: 'output-available', output: { answer: 'Counter' } } : p)),
```

The owner can also type a new message while the question is unanswered. A tool call with no result followed by a user message is a history providers reject, so the server closes the open call as `output-error` before appending the message (`closeOpenToolCalls` in `apps/api/src/services/chat.ts`), and the model reads that the owner moved on. [../ai-sdk/04-tools-and-generative-ui.md](../ai-sdk/04-tools-and-generative-ui.md#an-unanswered-call-is-closed-when-the-owner-moves-on) has the reproduction of the failure this prevents.

## A tool that needs approval: deleteFile

`deleteFile` has an `execute`, but the call site says it may not run on the model's word alone:

```ts
toolApproval: { deleteFile: 'user-approval' },
```

The bundled docs describe `'user-approval'` as "emit an approval request and wait for an explicit response" (`03-agents/06-tool-approvals.mdx`). The first run ends with the tool part in `approval-requested`. The owner approves or denies in the browser, the assistant message comes back with the response recorded on the part, and on the second run the SDK either executes the tool or tells the model it was denied, before the model is asked anything.

The difference from `askChoice` is where the work happens. `askChoice`'s result is whatever the browser says. `deleteFile` still executes on the server, with the server's checks, and only the permission comes from the browser.

That permission is part of a message the client sends, and Zuesly replaces the stored assistant message with the client's copy. A modified client could therefore mark an approval as given. The damage is limited to the caller's own app, which they can already edit, so this is an integrity gap in the human-in-the-loop step and not a privilege escalation. The SDK has an option that signs approval requests so the server can verify the response; Zuesly does not set it yet. Details are in [../ai-sdk/04-tools-and-generative-ui.md](../ai-sdk/04-tools-and-generative-ui.md).

## Errors

There are three places an error can come from, and they surface differently.

| Where | What happens |
| --- | --- |
| A tool's `execute` throws | `tool-output-error` on that tool part. The run continues and the model sees the message |
| The model stream errors | An `error` chunk in the stream. The run ends and is recorded `failed` |
| `execute` of the outer stream throws, or the producer cannot write to Redis | The outer `onError` or the producer's `catch` emits an `error` chunk; the run is recorded `failed` |

One function decides what text the client sees, and it is given to both streams:

```ts
// apps/api/src/agent/run-agent.ts
const errorText = (error: unknown) => {
  logger.error({ err: error, runId: input.runId }, 'agent run failed');
  return error instanceof Error && error.message.startsWith('The mock model')
    ? error.message
    : 'The agent hit an error. Try again.';
};
// ...
createUIMessageStream<ZueslyUIMessage>({ originalMessages: input.history, onError: errorText, /* ... */ });
// ...
toUIMessageStream({ stream: result.stream, /* ... */ sendReasoning: true, onError: errorText });
```

The real error is logged with the run id and never sent. Two things about the middle row explain why the function is passed twice and why the status needs its own flag:

- The model's error passes through the inner `toUIMessageStream`, not through the outer stream's `onError`. Without an `onError` there, the client would receive the SDK's default text.
- The outer stream's outcome stays `unknown` after an `error` chunk, because nothing declares one. So the loop that forwards the model's chunks sets `modelFailed` when it sees an `error` chunk, and `onEnd` records the run as `failed` when that flag is set or the outcome is `failed`.

A run whose model call failed therefore shows as `failed` in the run list, and its stream contains the `error` chunk with Zuesly's text (`apps/api/test/editing.test.ts`, "records a run whose model failed as failed").

## The mock model

`ZUESLY_MODEL` defaults to `mock`. The mock is a real implementation of the provider interface, not a stub around `streamText`:

```ts
// apps/api/src/agent/mock/model.ts
export function createMockModel(delayMs: number): LanguageModelV4 {
  // ...
  return {
    specificationVersion: 'v4',
    provider: 'zuesly-mock',
    modelId: 'mock-builder-1',
    // ...
    async doStream({ prompt, abortSignal }) {
      const plan = planStep(prompt);
```

It emits the same stream parts a provider emits (`reasoning-start`, `text-delta`, `tool-input-delta`, `tool-call`, `finish` with usage), paced by `ZUESLY_MOCK_DELAY_MS`. Everything above it runs for real: the tool loop, the tools against Postgres, the UI message stream, the run log, the browser.

It exists for three reasons.

- **A fresh clone works.** No key, no account, no cost, and the whole product is usable: build an app, ask a question, approve a delete, stop a run, reload mid-stream.
- **Tests are deterministic.** `planStep` in `apps/api/src/agent/mock/script.ts` decides the next step from the prompt alone, with no hidden state. The same conversation always yields the same step, including when a run is resumed or replayed.
- **Every path can be triggered on purpose.** The script keys on words in the request.

| The request contains | The mock does |
| --- | --- |
| Nothing special, no files yet | Writes `index.html`, `styles.css`, `app.js` and a roadmap, then summarises |
| Anything, and files exist | Reads a file, then rewrites it |
| A colour name, and files exist | Reads `styles.css` and changes the accent |
| `ask`, `choose`, `which`, `not sure` | Calls `askChoice` |
| `delete` or `remove`, and files exist | Calls `deleteFile`, which triggers approval |
| `fail` or `crash` | Emits a stream error |
| Plan mode | Only updates the roadmap |

[../ai-sdk/08-testing-with-mock-models.md](../ai-sdk/08-testing-with-mock-models.md) compares this with the SDK's own `MockLanguageModelV4`.

## Switching to a real provider

Model selection is one function, `resolveModel` in `apps/api/src/agent/model.ts`, driven by env that `apps/api/src/config.ts` validates.

| Variable | Meaning |
| --- | --- |
| `ZUESLY_MODEL` | `mock`, or `<provider>:<model id>` where provider is `anthropic`, `openai` or `gateway` |
| `ANTHROPIC_API_KEY` | Required when the provider is `anthropic` |
| `OPENAI_API_KEY` | Required when the provider is `openai` |
| `AI_GATEWAY_API_KEY` | Required when the provider is `gateway` |
| `ZUESLY_MOCK_DELAY_MS` | Milliseconds between mock chunks; only used by the mock |

The api loads `.env.local` from the repository root if it exists, then parses the environment. Set `ZUESLY_MODEL` and the matching key there, or in the process environment, and restart the api.

For `anthropic` and `openai` the key is passed to the provider factory explicitly. For `gateway` the model id is handed to `streamText` as a plain string:

```ts
// apps/api/src/agent/model.ts
case 'gateway':
  if (!config.AI_GATEWAY_API_KEY) throw new Error('ZUESLY_MODEL uses gateway, so AI_GATEWAY_API_KEY must be set');
  return { model: modelId, label: spec };
```

A string model id resolves through the SDK's global provider, which the bundled docs say "is set to the Vercel AI Gateway" by default (`03-ai-sdk-core/45-provider-management.mdx`). The gateway provider reads its key from the environment itself; Zuesly only checks that it is there.

A missing key is an error that names the variable, never a fall back to the mock:

```ts
// apps/api/src/agent/model.ts
/**
 * Turns `ZUESLY_MODEL` into a model. A missing key is a boot-time error naming
 * the variable, never a silent fall back to the mock: an owner who configured
 * a provider must not get scripted answers that look real.
 */
```

`apps/api/src/server.ts` calls `resolveModel()` once before it starts listening, so a misconfigured key stops the boot with the variable named, and never reaches a chat request.

Nothing else changes when the model does. The tools, the stream, the run log and the client see the same chunk types from any provider. What does change is everything the mock cannot show: real latency, real token usage in the metadata, reasoning only where the provider returns it, and a model that may call tools in an order the script never does.
