# 01 Mental model

A model response in the AI SDK is the same information in four successive shapes. Three functions do the converting. Nearly every question about the SDK ("where does this field come from", "why did the client not get that error") is answered by asking which shape you are looking at and which converter sits before it.

![Provider stream parts become core stream parts, then UI message chunks, then message parts](images/layers.svg)

| # | Shape | Type | Produced by | Lives in |
| --- | --- | --- | --- | --- |
| 1 | Provider stream parts | `LanguageModelV4StreamPart` | a provider's `doStream()` | one model call |
| 2 | Core stream parts | `TextStreamPart` | `streamText(...).stream` | one run of the tool loop |
| 3 | UI message chunks | `UIMessageChunk` | `toUIMessageStream`, `createUIMessageStream` | the wire, and Zuesly's run log |
| 4 | Message parts | `UIMessage['parts']` | `useChat`, `readUIMessageStream` | client state, and Zuesly's `messages` table |

The names overlap on purpose (`text-delta` exists in the first three), and that is the trap: a `text-delta` at layer 1 carries `delta`, at layer 3 it carries `delta` too, but a `tool-input-delta` carries `delta` at layer 1 and `inputTextDelta` at layer 3, and a layer 1 `tool-call` has become `tool-input-available` by layer 3. Always say which layer.

## Shape 1: provider stream parts

A provider is an object that implements `LanguageModelV4`. Its `doStream` returns a `ReadableStream` of `LanguageModelV4StreamPart`. This is the only shape that differs per provider internally, and the only one a provider author writes. From `@ai-sdk/provider/dist/index.d.ts`:

```ts
export type LanguageModelV4StreamPart = {
  type: 'text-start';
  providerMetadata?: SharedV4ProviderMetadata;
  id: string;
} | {
  type: 'text-delta';
  id: string;
  providerMetadata?: SharedV4ProviderMetadata;
  delta: string;
} | // ... reasoning-start/delta/end, tool-input-start/delta/end, tool-call, ...
{
  type: 'finish';
  usage: LanguageModelV4Usage;
  finishReason: LanguageModelV4FinishReason;
  providerMetadata?: SharedV4ProviderMetadata;
} // ...
```

Zuesly writes this shape by hand in its mock model, which is the clearest way to see it. `apps/api/src/agent/mock/model.ts`:

```ts
for (const [i, call] of (plan.toolCalls ?? []).entries()) {
  const id = `${stepId}-call-${i}`;
  const input = JSON.stringify(call.input);
  yield { type: 'tool-input-start', id, toolName: call.toolName };
  for (const delta of slices(input, 48)) yield { type: 'tool-input-delta', id, delta };
  yield { type: 'tool-input-end', id };
  yield { type: 'tool-call', toolCallId: id, toolName: call.toolName, input };
}
```

Three facts about this layer that matter later:

- A tool call is announced twice: once as a streamed string (`tool-input-start`, `tool-input-delta`, `tool-input-end`) and once whole (`tool-call`, with `input` as a JSON string). The streamed form is what lets a UI show a file being written; the whole form is what gets executed.
- A provider stream is one model call. It has no notion of steps, and it never contains a tool result that Zuesly's own code produced.
- Usage is nested here (`inputTokens: { total, noCache, cacheRead, cacheWrite }`), which is the form the mock returns from `usage()`. By the time `streamText` exposes it, it is flat: `LanguageModelUsage` in `ai/dist` has `inputTokens: number | undefined` with the breakdown under `inputTokenDetails`. `run-agent.ts` reads the flat form.

## Shape 2: core stream parts

`streamText` takes a model, a prompt and tools, and runs the loop: call the model, execute the tool calls it made, feed the results back, call the model again. Its `stream` is that whole run as `TextStreamPart`s. The reference entry (`07-reference/01-ai-sdk-core/02-stream-text.mdx`) describes `stream` as "A stream with all events, including text deltas, tool calls, tool results, and errors."

Zuesly's call, `apps/api/src/agent/run-agent.ts`:

```ts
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

What this layer adds on top of layer 1:

- **Steps.** Each model call is wrapped in `start-step` and `finish-step`. The loop continues while the last step produced tool results and `stopWhen` has not fired. The reference gives the default as `isStepCount(1)`, so without `stopWhen` a tool call ends the run after one step; Zuesly allows eight.
- **Tool execution.** A `tool-call` for a tool that has an `execute` function is followed by a `tool-result` or a `tool-error`. A tool without `execute` (Zuesly's `askChoice`) produces only the `tool-call`, and the loop ends there.
- **Approvals.** With `toolApproval` set to `'user-approval'` for a tool, its call produces a `tool-approval-request` and no execution.
- **Run boundaries.** `start`, `finish`, and `abort` or `error` when the run does not end normally.

`streamText` returns immediately, without waiting for the model, and it does not throw: `03-ai-sdk-core/05-generating-text.mdx` says it "immediately starts streaming and suppresses errors", and that it "is using backpressure and only generates tokens as they are requested. You need to consume the stream in order for it to finish." So a failure shows up as an `error` part in the stream, not as an exception at the call site. The other properties of the result (`result.usage`, `result.finishReason`) are promises that settle when the stream has been consumed, which is why `run-agent.ts` awaits them only after its `for await` loop.

### v7 names

Zuesly uses the v7 names throughout. The migration guide (`08-migration-guides/23-migration-guide-7-0.mdx`) has a section for each:

| v7 | Before | Guide section |
| --- | --- | --- |
| `instructions` | `system` | "`system` Renamed to `instructions`" |
| `result.stream` | `result.fullStream` | "`StreamTextResult.fullStream` Renamed to `stream`" |
| `onEnd` | `onFinish` | "`onFinish` Renamed to `onEnd`" |
| `isStepCount(n)` | `stepCountIs(n)` | "Stop Condition Helper Rename" |
| `toolApproval` on the call | `needsApproval` on the tool | "Migrate Deprecated `needsApproval` to `toolApproval`" |
| `toUIMessageStream({ stream: result.stream })` | `result.toUIMessageStream()` | "`streamText` Response Helpers Deprecated" |

The old names still resolve in this version as deprecated aliases (the guide says so for `fullStream`, and `ai/dist/index.d.ts` exports `isStepCount as stepCountIs`). The guide's own v7 example for `toUIMessageStream` still passes `onFinish`, which the types mark `@deprecated Use onEnd instead`.

## Shape 3: UI message chunks

`toUIMessageStream({ stream })` maps core stream parts to `UIMessageChunk`s: the vocabulary a client understands. This is the shape that crosses the network, one JSON object per SSE frame, and [chapter 2](02-wire-protocol.md) covers every chunk.

The mapping is not one to one:

| Core stream part | UI message chunk | Note |
| --- | --- | --- |
| `text-delta` | `text-delta` | same fields |
| `tool-input-delta` | `tool-input-delta` | `delta` becomes `inputTextDelta`, `id` becomes `toolCallId` |
| `tool-input-end` | (none) | captured streams have no such chunk |
| `tool-call` | `tool-input-available` | `input` is parsed JSON, no longer a string |
| `tool-result` | `tool-output-available` | |
| `tool-error` | `tool-output-error` | error text, see below |
| `error` | `error` | text replaced by `onError`'s return value |
| `finish` | `finish` | usage is dropped unless you put it in `messageMetadata` |

Two things are deliberately lost in this conversion:

- **Errors are masked.** A model or stream error becomes `{"type":"error","errorText":"An error occurred."}` unless you pass `onError`. The types say of `onError`: "Process an error, e.g. to log it. Default to `() => 'An error occurred.'`".
- **Usage and provider detail are not sent.** The client learns token counts only if the server writes them into message metadata, which Zuesly does in its `finish` chunk.

### createUIMessageStream: owning the message

`toUIMessageStream` alone is enough when the response is exactly what the model said. Zuesly needs more in the same assistant message: a phase indicator, a part per changed file, the version that was snapshotted. For that it wraps the model's chunks in `createUIMessageStream`, whose `writer` can emit any chunk. `apps/api/src/agent/run-agent.ts`:

```ts
return createUIMessageStream<ZueslyUIMessage>({
  originalMessages: input.history,
  // ...
  execute: async ({ writer }) => {
    writer.write({
      type: 'start',
      messageId: continues ? last.id : ulid(),
      messageMetadata: { runId: input.runId, model: label, startedAt: Date.now() },
    });
    // ...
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
    // ... data-version, then:
    writer.write({ type: 'finish', finishReason, messageMetadata: { /* ... */ } });
  },
```

The rule this follows is in the reference (`07-reference/02-ai-sdk-ui/40-create-ui-message-stream.mdx`): "The outer stream owns the assistant message lifecycle." There must be exactly one `start` and one `finish` per message, so the inner `toUIMessageStream` is told `sendStart: false, sendFinish: false` and the outer code writes both itself. The types describe the two options the same way: "Set to false if you are using additional streamText calls that send additional data."

The reference example uses `writer.merge(stream)` for the inner stream. Zuesly iterates and calls `writer.write(chunk)` instead, because it needs to look at each chunk on the way through (to stamp `firstTokenAt` and count steps).

Because the outer stream is typed `createUIMessageStream<ZueslyUIMessage>`, `writer.write` only accepts data chunks whose `type` and `data` match `ZueslyDataParts`. `packages/contracts/src/messages.ts`:

```ts
export type ZueslyUIMessage = UIMessage<MessageMetadata, ZueslyDataParts, ZueslyUITools>;
export type ZueslyUIMessageChunk = UIMessageChunk<MessageMetadata, ZueslyDataParts>;
```

`UIMessage` takes three type parameters, in this order: metadata, data parts, tools. Everything typed about a message on either side of the wire comes from that one line.

## Shape 4: message parts

The client folds chunks into a `UIMessage`: `{ id, role, metadata?, parts }`. The parts are what a component tree renders and what gets stored. From `ai/dist`:

```ts
type UIMessagePart<DATA_TYPES extends UIDataTypes, TOOLS extends UITools> =
  TextUIPart | CustomContentUIPart | ReasoningUIPart | ToolUIPart<TOOLS> | DynamicToolUIPart |
  SourceUrlUIPart | SourceDocumentUIPart | FileUIPart | ReasoningFileUIPart |
  DataUIPart<DATA_TYPES> | SteeringMessageUIPart | StepStartUIPart;
```

Many chunks collapse into few parts. A `text-start`, any number of `text-delta`s and a `text-end` become one `{ type: 'text', text, state }`. Four tool chunks become one `{ type: 'tool-writeFile', toolCallId, state, input, output }` whose `state` advanced as they arrived. A `start-step` becomes a `step-start` part; a `finish-step` leaves nothing behind.

The same reduction runs in two places:

- in the browser, inside `useChat`;
- on the server, inside `createUIMessageStream`, when `originalMessages` is given. That is how Zuesly's `onEnd` receives a finished `responseMessage` to store without parsing its own stream:

```ts
onEnd: async ({ responseMessage, outcome, isAborted }) => {
  const status = isAborted || input.signal.aborted ? 'stopped' : outcome.status === 'failed' ? 'failed' : 'completed';
  await input.onEnd({ responseMessage, status });
},
```

`readUIMessageStream` (`04-ai-sdk-ui/24-reading-ui-message-streams.mdx`) exposes the reducer on its own: it takes a stream of chunks and yields the message after each one. It is the tool to reach for when something other than `useChat` needs the assembled message, such as a stream inspector that wants to show the message as of chunk N.

Zuesly's integration test asserts on this shape after a real run. `apps/api/test/chat.test.ts`:

```ts
expect(stored.messages[1]!.parts.some((p) => p.type === 'tool-writeFile')).toBe(true);
expect(stored.messages[1]!.parts.some((p) => p.type === 'data-agent-phase')).toBe(false);
```

The second line is the transient rule from [chapter 5](05-data-parts-and-metadata.md): a chunk can exist at layer 3 and never reach layer 4.

## Going back down: convertToModelMessages

The next request has to turn stored layer 4 messages back into a prompt. `convertToModelMessages(history, { tools })` does that: text parts become text content, tool parts become a tool call plus a tool result, and a tool part in `approval-responded` state becomes a `tool-approval-response` that lets the tool loop execute (or refuse) the call. Custom data parts do not reach the model unless you pass a `convertDataPart` callback (`07-reference/02-ai-sdk-ui/31-convert-to-model-messages.mdx` documents that for user messages; Zuesly passes none). The round trip is why layer 4 is the thing to persist: it is the only shape that can be rendered and can be replayed to the model.

The mock model reads the result of this conversion to decide what to do next, which shows what the model sees. `apps/api/src/agent/mock/script.ts`:

```ts
for (const message of prompt.slice(lastUser + 1)) {
  if (message.role !== 'tool') continue;
  for (const part of message.content) {
    if (part.type !== 'tool-result') continue;
    const output = part.output.type === 'json' || part.output.type === 'text' ? part.output.value : undefined;
    results.push({ toolName: part.toolName, output });
  }
}
```

## A worked trace

One `writeFile` call, followed through every layer:

| Layer | What exists |
| --- | --- |
| 1 | `tool-input-start {id, toolName}`, several `tool-input-delta {id, delta}`, `tool-input-end {id}`, `tool-call {toolCallId, toolName, input: "<json string>"}` |
| 2 | the same, then `tool-result` once `execute` in `apps/api/src/agent/tools.ts` returns |
| 3 | `tool-input-start`, several `tool-input-delta {toolCallId, inputTextDelta}`, `tool-input-available {input: {...}}`, Zuesly's own `data-file-change` written from inside `execute`, `tool-output-available {output}` |
| 4 | one part `{ type: 'tool-writeFile', state: 'output-available', input, output }` and one part `{ type: 'data-file-change', id: 'file:index.html', data }` |

## Inconsistencies met in this chapter

- The migration guide's v7 examples for `toUIMessageStream` pass `onFinish`; the types deprecate it in favour of `onEnd`. Zuesly uses `onEnd`.
- `04-ai-sdk-ui/24-reading-ui-message-streams.mdx` switches on `part.type` values `'tool-call'` and `'tool-result'` and reads `part.args`. Those are not members of `UIMessagePart` in the types; tool parts are `tool-<name>` or `dynamic-tool` with `input` and `output`.

Next: [02 Wire protocol](02-wire-protocol.md).
