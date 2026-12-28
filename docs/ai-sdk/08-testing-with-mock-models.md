# 08. Testing with mock models

A language model is slow, costs money and answers differently each time. None of that is acceptable in a test, or in a development loop where the thing being worked on is the streaming UI and not the model's prose. The SDK's answer is to swap the model for a fake that speaks the same provider interface. Everything above the model (the tool loop, the UI message stream, persistence, the browser) then runs for real.

This chapter covers the helpers the SDK ships, then Zuesly's own mock model, which takes a different route to the same goal, and how the integration tests use it.

Doc paths are relative to `apps/api/node_modules/ai/docs/`.

## Why mocking at the provider layer works

Chapter [01-mental-model.md](01-mental-model.md) describes the layers. The lowest one is the provider specification: an object with `doGenerate` and `doStream`, where `doStream` returns a `ReadableStream` of `LanguageModelV4StreamPart`. `streamText` knows nothing about a provider beyond that interface. Any object that satisfies it is a model.

So a fake at this layer is not a stub of `streamText`. `streamText` itself runs: it parses tool inputs, validates them against schemas, executes tools, loops to the next step, tracks usage. A test built this way exercises the application's real call into the SDK.

## What the SDK ships

From `03-ai-sdk-core/55-testing.mdx`:

> You can import the following helpers from `ai/test`:
>
> - `MockEmbeddingModelV4`: A mock embedding model using the embedding model v4 specification.
> - `MockLanguageModelV4`: A mock language model using the language model v4 specification.
> - `mockId`: Provides an incrementing integer ID.
> - `mockValues`: Iterates over an array of values with each call. Returns the last value when the array is exhausted.

and `simulateReadableStream`, which is imported from `ai`, not from `ai/test`.

The type declarations in `apps/api/node_modules/ai/dist/test/index.d.ts` export more than the page lists: mocks for image, speech, transcription, reranking and video models, `MockProviderV4`, V3 variants of several of these (including `MockLanguageModelV3`), and array/stream conversion helpers. Those are visible in types only; the testing page does not describe them.

### `MockLanguageModelV4`

The constructor takes `doGenerate` and `doStream`. Each can be a function, a single result, or an array of results that are returned one per call. The array form is how a multi-step tool loop is scripted. The docs' agent example gives two `doGenerate` results, a tool call and then the final text:

```ts
// 03-ai-sdk-core/55-testing.mdx
const model = new MockLanguageModelV4({
  doGenerate: [
    {
      content: [
        {
          type: 'tool-call',
          toolCallId: 'call-1',
          toolName: 'weather',
          input: '{"city":"San Francisco"}',
        },
      ],
      finishReason: { unified: 'tool-calls', raw: undefined },
      usage,
      warnings: [],
    },
    {
      content: [{ type: 'text', text: 'It is 72°F in San Francisco.' }],
      finishReason: { unified: 'stop', raw: undefined },
      usage,
      warnings: [],
    },
  ],
});
```

The mock records what it was asked. The same example ends with `expect(model.doGenerateCalls).toHaveLength(2)`; there is a matching `doStreamCalls` (from the type declarations). Asserting on the recorded call options is how a test checks what prompt the application actually built.

Three details in that snippet are the v4 provider shapes, and they are easy to get wrong from memory:

- A tool call's `input` is a JSON **string**, not an object. Parsing and validating it is `streamText`'s job.
- `finishReason` is an object, `{ unified, raw }`.
- `usage` is nested: `inputTokens: { total, noCache, cacheRead, cacheWrite }` and `outputTokens: { total, text, reasoning }`.

### `simulateReadableStream`

`07-reference/01-ai-sdk-core/75-simulate-readable-stream.mdx`: it "creates a ReadableStream which emits provided values sequentially with configurable delays". It takes `chunks`, `initialDelayInMs` and `chunkDelayInMs`; both delays default to 0, and `null` skips the delay entirely.

It has two documented uses. The first is the body of a mocked `doStream`:

```ts
// 03-ai-sdk-core/55-testing.mdx
const result = streamText({
  model: new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: 'text-start', id: 'text-1' },
          { type: 'text-delta', id: 'text-1', delta: 'Hello' },
          { type: 'text-delta', id: 'text-1', delta: ', ' },
          { type: 'text-delta', id: 'text-1', delta: 'world!' },
          { type: 'text-end', id: 'text-1' },
          {
            type: 'finish',
            finishReason: { unified: 'stop', raw: undefined },
            logprobs: undefined,
            usage: { /* ... */ },
          },
        ],
      }),
    }),
  }),
  prompt: 'Hello, test!',
});
```

The second skips the model layer altogether and fakes the wire: a route that returns hand-written SSE frames, for developing a client against a fixed stream.

```ts
// 03-ai-sdk-core/55-testing.mdx
chunks: [
  `data: {"type":"start","messageId":"msg-123"}\n\n`,
  `data: {"type":"text-start","id":"text-1"}\n\n`,
  `data: {"type":"text-delta","id":"text-1","delta":"This"}\n\n`,
  // ...
  `data: {"type":"finish"}\n\n`,
  `data: [DONE]\n\n`,
],
```

That example sets the `x-vercel-ai-ui-message-stream: v1` header by hand. In application code, spread `UI_MESSAGE_STREAM_HEADERS` instead, as `apps/api/src/http/sse.ts` does. The frames are the protocol described in [02-wire-protocol.md](02-wire-protocol.md).

### Two levels, two purposes

| Level | Fake | What still runs for real | Good for |
| --- | --- | --- | --- |
| Provider | `MockLanguageModelV4`, or any `LanguageModelV4` object | `streamText`, tool execution, UI message stream, persistence | Server tests, end-to-end development without a provider |
| Wire | `simulateReadableStream` of SSE frames | Only the client | Building or testing UI against an exact chunk sequence |

Zuesly's recorded runs are a ready source for the second level. `GET /api/threads/:threadId/runs/:runId/chunks` returns the chunks a real run produced, with timestamps; replaying those through `simulateReadableStream` gives a client test a stream that is known to be real.

## Zuesly's mock model

Zuesly does not use `MockLanguageModelV4`. It writes the provider object out by hand:

```ts
// apps/api/src/agent/mock/model.ts
export function createMockModel(delayMs: number): LanguageModelV4 {
  let stepCounter = 0;

  return {
    specificationVersion: 'v4',
    provider: 'zuesly-mock',
    modelId: 'mock-builder-1',
    supportedUrls: {},

    async doGenerate() {
      throw new Error('The mock model only streams');
    },

    async doStream({ prompt, abortSignal }) {
      const plan = planStep(prompt);
      // ...
```

The reason is what it is for. `MockLanguageModelV4` is a test double: the test knows the script and hands it over. Zuesly's mock is the **default model of the running application**:

```ts
// apps/api/src/config.ts
/** `mock`, or `<provider>:<model id>` with provider anthropic, openai or gateway. */
ZUESLY_MODEL: z.string().default('mock'),
```

A fresh clone with no API key boots, and a person can type any prompt into the chat and watch an agent build something. No fixed script covers "any prompt". The mock has to decide what to do from the conversation, the way a model does. An array of canned results cannot; a function of the prompt can. (A function passed to `MockLanguageModelV4`'s `doStream` could host the same logic. The hand-written object is that plus an explicit `doGenerate` that refuses, and no dependency on a test entry point from production code.)

The file comment states the goal:

```ts
// apps/api/src/agent/mock/model.ts
/**
 * A language model with no provider behind it. It streams reasoning, text and
 * tool calls in the same V4 stream parts a real provider emits, so every layer
 * above it (the tool loop, the UI message stream, the browser) runs for real,
 * for free, and the same way on every run.
 */
```

### Deciding a step from the prompt alone

The loop calls `doStream` once per step. Each call receives the full prompt: instructions, history, and any tool results from earlier steps of this turn. `planStep` reads that and returns a plan for one step:

```ts
// apps/api/src/agent/mock/script.ts
export type ToolCallPlan = { toolName: string; input: unknown };
export type StepPlan = { reasoning?: string; text?: string; toolCalls?: ToolCallPlan[]; fail?: string };
```

It keeps no state between calls:

```ts
// apps/api/src/agent/mock/script.ts
/**
 * Decides the next model step from the prompt alone, the way a real model
 * would: no hidden state, so a resumed or replayed run plans the same step.
 */
export function planStep(prompt: LanguageModelV4Prompt): StepPlan {
  const { request, results, hasFiles, planMode } = readTurn(prompt);
```

`readTurn` extracts from the provider-format prompt: the text of the last user message, the tool results that came after it, whether the instructions list any files, and whether they say PLAN mode. Tool results are how the mock knows which step of a turn it is on. No results means step one; a `readFile` result means "now write the edit"; anything else means "say done".

Being a pure function of the prompt matters for more than tidiness. A turn in Zuesly can span two HTTP requests and two runs: `askChoice` ends the first run, and the browser's answer starts a second. A mock that counted calls would need its counter to survive between them. A mock that reads the prompt sees the `askChoice` result in history and carries on:

```ts
// apps/api/src/agent/mock/script.ts
if (last?.toolName === 'askChoice') {
  const answer = (last.output as { answer?: string } | undefined)?.answer ?? 'landing';
  return buildStep(`${answer} ${request}`);
}
```

It also means the plan functions can be unit-tested with a hand-built prompt array and no SDK at all.

### The script

`planStep` is a chain of rules, checked in order. The first match wins.

| Condition | Plan | SDK path it exercises |
| --- | --- | --- |
| Request contains `fail` or `crash`, no tool results yet | Reasoning, then an `error` stream part | Error handling and the `error` chunk |
| Last tool result is `askChoice` | Build the app the answer names | Continuing an assistant message after a client-side tool output |
| Last tool result is `readFile` | Text, then `writeFile` with the edited content | A read-then-write tool chain across steps |
| Any other tool result | Closing text only | The final step of a loop |
| Instructions say PLAN mode | Reasoning, text, `updateRoadmap` | A tool that writes no files |
| Request contains `ask`, `choose`, `not sure` or `which` | Text, then `askChoice` | A tool with no `execute`: the loop stops and waits for the browser |
| Request contains `delete` or `remove`, and files exist | Text, then `deleteFile` | Tool approval (`toolApproval: { deleteFile: 'user-approval' }`) |
| Files exist | Reasoning, then `readFile` | A tool-only step with no text |
| Otherwise | Reasoning, text, one `writeFile` call per generated file and `updateRoadmap` | Several tool calls in one step, streamed tool input |

Each row is there to make one path through the SDK reachable by typing a sentence. The words are the test fixtures: `not sure, ask me` in the integration test is what selects the `askChoice` row.

The generated apps come from `apps/api/src/agent/mock/templates.ts`: a todo list, a counter or a landing page, picked by keywords, with an accent colour picked by colour words. Follow-up edits are deliberately small (retitle, recolour, append a note), and the mock says so in its own reply: "A real model would apply the change itself."

### Turning a plan into stream parts

`partsOf` converts a plan into the same `LanguageModelV4StreamPart` sequence a provider would send, in a fixed order: reasoning, then text, then tool calls.

```ts
// apps/api/src/agent/mock/model.ts
for (const [i, call] of (plan.toolCalls ?? []).entries()) {
  const id = `${stepId}-call-${i}`;
  const input = JSON.stringify(call.input);
  yield { type: 'tool-input-start', id, toolName: call.toolName };
  for (const delta of slices(input, 48)) yield { type: 'tool-input-delta', id, delta };
  yield { type: 'tool-input-end', id };
  yield { type: 'tool-call', toolCallId: id, toolName: call.toolName, input };
}
```

Compare with the docs' `MockLanguageModelV4` example, which sends only a `tool-call`. Zuesly's mock also streams the input in slices first. That is what makes `tool-input-delta` chunks appear on the wire and the `input-streaming` state appear on the client, so a file can be seen being written. The integration test asserts those chunks are present. Text is sliced the same way (six characters per delta, twelve for reasoning) so that streaming is visible.

`doStream` wraps the parts with the stream bookkeeping a provider sends: `stream-start` and `response-metadata` first, `finish` last.

```ts
// apps/api/src/agent/mock/model.ts
controller.enqueue({
  type: 'finish',
  finishReason: { unified: plan.toolCalls?.length ? 'tool-calls' : plan.fail ? 'error' : 'stop', raw: undefined },
  usage: usage(promptChars, outputChars),
});
```

The finish reason is what drives the loop: `tool-calls` tells `streamText` to execute the tools and call the model again; `stop` ends the turn. Usage is an estimate of four characters per token over the serialized prompt and the emitted deltas, in the nested v4 shape, so the token fields in message metadata are populated and grow with the conversation.

Two behaviours make the mock act like a provider in time as well as in shape:

- **Delay.** It sleeps `delayMs` after each part. The value comes from `ZUESLY_MOCK_DELAY_MS` (default 18), "so streaming is visible without a provider".
- **Abort.** It checks `abortSignal` before each part and stops emitting. That is the signal Zuesly's stop endpoint aborts, so stopping a mock run behaves like stopping a real one.

What is the same on every run is the plan: the same prompt yields the same text and the same tool calls. The ids are not: `stepId` includes `Date.now()`, so text ids and tool call ids differ between runs. Tests should assert on chunk types and payloads, not on ids, and Zuesly's do.

### What the mock cannot tell you

The mock proves the plumbing. It says nothing about:

- whether the instructions in `apps/api/src/agent/instructions.ts` make a real model behave;
- malformed or schema-invalid tool input, which the mock never produces;
- provider-specific stream details: reasoning signatures, provider metadata, cache token counts, rate-limit errors;
- real latency and time to first token.

Those need a run against a real provider, selected with `ZUESLY_MODEL` (see [../architecture/04-agent-and-tools.md](../architecture/04-agent-and-tools.md)). `resolveModel` refuses to fall back to the mock when a provider is configured without its key, so a misconfigured provider fails loudly instead of quietly producing scripted answers:

```ts
// apps/api/src/agent/model.ts
if (!config.ANTHROPIC_API_KEY) throw new Error('ZUESLY_MODEL uses anthropic, so ANTHROPIC_API_KEY must be set');
```

## The integration tests

The tests in `apps/api/test/` run the whole api against the mock. Nothing is stubbed:

- **HTTP** goes through Hono's in-process `request`, so there is no listening port:

  ```ts
  // apps/api/test/helpers.ts
  export const api = createApp();
  // ...
  get: async (path) => api.request(path, { headers: { cookie } }),
  ```

- **Auth** is the real login route; the helper keeps the session cookie from `set-cookie` and sends it on every call.
- **Postgres and Redis** are the real local ones. The tests need `pnpm infra:up` and `pnpm db:migrate` first; the verification ladder in the root `CLAUDE.md` lists this as the integration rung.
- **The model** is the mock, because `ZUESLY_MODEL` defaults to `mock`.

Each test signs in as a new user with a fresh email, which creates a new org, so tests do not see each other's rows. Rows are not cleaned up afterwards.

### Reading a stream in a test

`app.request` returns a standard `Response`. For a chat request the body is SSE, and the helper reads it to the end and parses the frames:

```ts
// apps/api/test/helpers.ts
export async function readChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: ') && frame !== 'data: [DONE]')
    .map((frame) => JSON.parse(frame.slice(6)));
}
```

`res.text()` resolves when the stream closes, which is when the run has ended and the tail has seen the end marker. So awaiting it is also how a test waits for a run to finish. Keepalive comments (`: keepalive`) do not start with `data: ` and are filtered out.

The test then asserts on the sequence of chunk types:

```ts
// apps/api/test/chat.test.ts
expect(types[0]).toBe('start');
expect(types.at(-1)).toBe('finish');
expect(types).toContain('reasoning-delta');
expect(types).toContain('tool-input-delta');
expect(types).toContain('tool-output-available');
expect(types).toContain('data-file-change');
expect(types).toContain('data-version');
```

and, more importantly, on the effects: the files exist, a version was snapshotted with kind `ai`, the thread's `activeRunId` is null again, and the stored assistant message has a `tool-writeFile` part and no transient part.

### What the suite covers

Read the `it(...)` titles in `apps/api/test/chat.test.ts` for the current list. At the time of writing they cover: a full build run end to end; the recorded run matching the live stream chunk for chunk; 204 from the resume endpoint when idle; the `askChoice` pause and continuation; the one-run-per-thread lock answering 409; and another user's thread answering 404.

The `askChoice` test is the one to study for how a client-side tool looks from the server. It plays the browser's part by hand: fetch the stored assistant message, set the tool part to `output-available` with an output, and post the whole message back.

```ts
// apps/api/test/chat.test.ts
const answered = {
  ...assistant,
  parts: assistant.parts.map((p) => (p.type === 'tool-askChoice' ? { ...p, state: 'output-available', output: { answer: 'Counter' } } : p)),
};

const second = await readChunks(await client.send('POST', '/api/chat', { id: thread.id, message: answered }));
expect(second[0]).toMatchObject({ type: 'start', messageId: assistant.id });
```

That is exactly the request `useChat` produces after `addToolOutput` when the transport sends only the last message (see [04-tools-and-generative-ui.md](04-tools-and-generative-ui.md)).

Paths the mock makes reachable that the suite does not yet exercise: tool approval (approve and deny), stop, regenerate, the `fail` plan, plan mode, and resuming a run that is still in progress. Each has a trigger phrase or an endpoint ready.

### A trap in the delay setting

The mock delay is set to zero in the test runner's config, so it is in the environment before any module is evaluated:

```ts
// apps/api/vitest.config.ts
export default defineConfig({
  test: { include: ['test/**/*.test.ts'], testTimeout: 20_000, env: { ZUESLY_MOCK_DELAY_MS: '0' } },
});
```

It has to be set there and not in a test file. Imports are evaluated before a module's body, and importing `createApp` evaluates `apps/api/src/config.ts`, which parses `process.env` once at that moment. An assignment in the body of `test/helpers.ts` or inside a test runs after that and changes nothing.

The delay only affects speed, not results. The lock test does not depend on timing: both requests race for a Redis `SET NX`, and exactly one wins.

## Writing a new test against the mock

1. Find the rule in `planStep` that produces the behaviour, and the phrase that selects it. If no rule does, add one. Keep it a pure function of the prompt.
2. Create a user and an app with `signIn` and `createTestApp`.
3. Post to `/api/chat` with `userMessage('<phrase>')` and collect chunks with `readChunks`.
4. Assert on chunk types for the protocol, then on stored state through the API for the effect.
5. For a two-request flow (tool answer, approval), fetch the thread, modify the assistant message the way the browser would, and post it back as `message`.

For a unit test of code that takes a model as a parameter, `MockLanguageModelV4` with an array of results is less work than extending `planStep`, and its `doStreamCalls` lets the test assert on the prompt. Zuesly's `runAgent` resolves its model internally through `resolveModel()`, so today it can only be driven by the mock selected through configuration; passing the model in would open it to scripted tests of that kind.
