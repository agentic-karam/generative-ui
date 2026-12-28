# 04 Tools and generative UI

"Generative UI" in the AI SDK's UI layer means one thing: a tool call is a typed part of the message, and you render a component for it. `04-ai-sdk-ui/04-generative-user-interfaces.mdx` puts it as "the process of connecting the results of a tool call to a React component." There is no separate rendering channel. Everything in this chapter is about the tool part: its type, its states, and who moves it from one state to the next.

## Three ways a tool runs

`04-ai-sdk-ui/03-chatbot-tool-usage.mdx` names three execution patterns. Zuesly uses two of them and the approval variant of the first.

| Pattern | Who produces the output | Zuesly tools |
| --- | --- | --- |
| Server-side, automatic | `execute` on the server, inside the tool loop | `writeFile`, `readFile`, `listFiles`, `updateRoadmap` |
| Server-side, after approval | `execute` on the server, on a later request, once the owner approves | `deleteFile` |
| Client-side, automatic | `onToolCall` in the browser calls `addToolOutput` | none |
| Client-side, user interaction | the UI calls `addToolOutput` when a person answers | `askChoice` |

What decides the pattern is small. A tool with an `execute` function runs on the server. A tool without one is forwarded to the client and the loop stops. `toolApproval` on the call inserts a pause in front of `execute`.

## One definition, two sides

A tool's schemas live in the contracts package and nowhere else. `packages/contracts/src/tools.ts`:

```ts
export const toolSchemas = {
  writeFile: {
    input: z.object({ path: filePathSchema, content: z.string().max(200_000) }),
    output: z.object({ path: z.string(), bytes: z.number(), created: z.boolean() }),
  },
  // ...
  /** Has no server `execute`: the browser answers it, which pauses the agent loop on the owner. */
  askChoice: {
    input: z.object({
      question: z.string().min(1).max(300),
      options: z.array(z.string().min(1).max(80)).min(2).max(4),
    }),
    output: z.object({ answer: z.string() }),
  },
} as const;
```

The api attaches behaviour. `apps/api/src/agent/tools.ts`:

```ts
writeFile: tool({
  description: 'Create or replace one file of the app. Send the complete file content.',
  inputSchema: toolSchemas.writeFile.input,
  outputSchema: toolSchemas.writeFile.output,
  execute: async ({ path, content }) => {
    refuseInPlanMode();
    const result = await files.writeFile(env.appId, path, content);
    if (result.changed) env.onFileChange({ path, op: result.created ? 'create' : 'update', bytes: result.bytes });
    return { path, bytes: result.bytes, created: result.created };
  },
}),
// ...
askChoice: tool({
  description: 'Ask the owner to pick one option when the request is ambiguous.',
  inputSchema: toolSchemas.askChoice.input,
  outputSchema: toolSchemas.askChoice.output,
}),
```

The message type needs each tool's input and output types. The SDK's helper for that is `InferUITools<typeof tools>` (chatbot guide, "Type Inference for Tools"), which reads them off a tool set. Zuesly cannot use it in contracts, because the tool set with its `execute` functions lives in the api and contracts must stay importable by the browser. It builds the same shape from the schemas instead:

```ts
/** The `UITools` shape `UIMessage` wants: `{ [tool]: { input, output } }`. */
export type ZueslyUITools = {
  [K in ToolName]: {
    input: z.infer<(typeof toolSchemas)[K]['input']>;
    output: z.infer<(typeof toolSchemas)[K]['output']>;
  };
};
```

The result is the same as the guide's `InferUITools` output: `{ weather: { input: {...}; output: string } }`.

`outputSchema` on a tool with no `execute` is what gives `askChoice` a typed output at all. Without it the answer the browser supplies would have no declared shape for `validateUIMessages` to check on the way back in.

## The tool part

A static tool's part has `type: 'tool-<name>'`. From `ai/dist`:

```ts
type ToolUIPart<TOOLS extends UITools = UITools> = ValueOf<{ [NAME in keyof TOOLS & string]: {
  type: `tool-${NAME}`;
} & UIToolInvocation<TOOLS[NAME]>; }>;
```

`UIToolInvocation` is a union discriminated by `state`, and each state says which fields exist:

| `state` | `input` | `output` | `errorText` | `approval` |
| --- | --- | --- | --- | --- |
| `input-streaming` | `DeepPartial<input>` or undefined | no | no | no |
| `input-available` | complete | no | no | no |
| `approval-requested` | complete | no | no | `{ id, requestReason?, descriptor? }` |
| `approval-responded` | complete | no | no | `{ id, approved, reason? }` |
| `output-available` | complete | yes | no | present if it was approved |
| `output-error` | complete or undefined | no | yes | present if it was approved |
| `output-denied` | complete | no | no | `{ id, approved: false, reason? }` |

![input-streaming to input-available, then to an output state directly or through the approval states](images/tool-part-states.svg)

Narrow on `type`, then on `state`, and TypeScript gives the right fields. The generative UI guide's example is the minimal form:

```tsx
if (part.type === 'tool-displayWeather') {
  switch (part.state) {
    case 'input-available':
      return <div key={index}>Loading weather...</div>;
    case 'output-available':
      return (
        <div key={index}>
          <Weather {...part.output} />
        </div>
      );
    case 'output-error':
      return <div key={index}>Error: {part.errorText}</div>;
    default:
      return null;
  }
}
```

The tool usage guide asks for more than that: "Typed tool parts also include the `approval-requested`, `approval-responded`, and `output-denied` states. Include these states when handling `part.state` exhaustively, even when a tool does not require approval."

Tools that are not known at compile time (MCP tools, for example) arrive as one generic part type, `dynamic-tool`, with a `toolName` field. Zuesly has none; the captured chunks in [chapter 2](02-wire-protocol.md#tool-chunks) all carry `dynamic: false`.

## Streaming tool input

The tool usage guide: "Tool call streaming is **enabled by default** ... partial tool calls are streamed as part of the data stream." Nothing needs switching on. While `tool-input-delta` chunks arrive, the part is in `input-streaming` and `part.input` is the JSON parsed so far, typed as a `DeepPartial`.

This is the feature an app builder leans on hardest. `writeFile`'s input is `{ path, content }` and the content is the whole file, so during `input-streaming` a component sees `part.input?.path` appear, then `part.input?.content` grow. Rendering that as a code block is how a file appears to be typed out.

```tsx
// Sketch. Zuesly's components are described in ../architecture/05-frontend.md.
function WriteFilePart({ part }: { part: Extract<ZueslyMessagePart, { type: 'tool-writeFile' }> }) {
  switch (part.state) {
    case 'input-streaming':
      // every field may be missing: the JSON is still arriving
      return <FileCard path={part.input?.path} code={part.input?.content ?? ''} busy />;
    case 'input-available':
      return <FileCard path={part.input.path} code={part.input.content} busy />;
    case 'output-available':
      return <FileCard path={part.output.path} code={part.input.content} bytes={part.output.bytes} />;
    case 'output-error':
      return <ToolError text={part.errorText} />;
    default:
      return null;
  }
}
```

Two cautions that follow from the wire format. The partial input is a best-effort parse of a truncated JSON string, so a field can be present but cut off mid-value. And the content of a large file is sent twice: once as deltas and once whole in `tool-input-available`. The message keeps one copy, but the run log keeps both, which matters for the storage discussion in [scaling](../architecture/07-scaling-to-10k-users.md).

`ZueslyMessagePart` in the sketch is exported from `packages/contracts/src/messages.ts` as `ZueslyUIMessage['parts'][number]`.

## A tool the browser answers: askChoice

`askChoice` has no `execute`. When the model calls it, `streamText` has nothing to run, the step ends, and the run finishes with `finishReason: 'tool-calls'`. A captured stream ends like this:

```
data: {"type":"tool-input-available","toolCallId":"mock-0-call-0","toolName":"askChoice","input":{"question":"What kind of app should this be?","options":["Todo list","Counter","Landing page"]}}
data: {"type":"finish-step"}
data: {"type":"finish","finishReason":"tool-calls","messageMetadata":{…}}
```

The assistant message is now stored with a `tool-askChoice` part in `input-available`. It stays there until someone supplies an output. On the client that is `addToolOutput`:

```ts
addToolOutput({ tool: 'askChoice', toolCallId: part.toolCallId, output: { answer: 'Counter' } });
```

`addToolOutput` only changes local state: the part becomes `output-available`. To continue the run the message has to be sent again. Either call `sendMessage()` with no argument ("If no message is provided, resubmits the current messages (useful after adding tool outputs)", reference) or set `sendAutomaticallyWhen`:

```ts
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai';

useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls });
```

The helper's doc comment in the types states its rule: "The last step of the message must have at least one tool invocation and all tool invocations must have a result."

What reaches Zuesly's server is the same assistant message, with the same id, one part changed. That is why `chatRequestSchema` describes `message` as "The new user message, or the assistant message being continued after a tool answer", why `buildHistory` replaces a stored message whose id matches, and why `run-agent.ts` reuses the id for the response:

```ts
const last = input.history.at(-1);
const continues = last?.role === 'assistant';
// ...
writer.write({
  type: 'start',
  messageId: continues ? last.id : ulid(),
```

The continued run appends its parts to the same message. The client sees one assistant bubble that asked a question, got an answer and then built the app; the thread still has two messages. The integration test drives exactly this without a browser. `apps/api/test/chat.test.ts`:

```ts
const answered = {
  ...assistant,
  parts: assistant.parts.map((p) => (p.type === 'tool-askChoice' ? { ...p, state: 'output-available', output: { answer: 'Counter' } } : p)),
};

const second = await readChunks(await client.send('POST', '/api/chat', { id: thread.id, message: answered }));
expect(second[0]).toMatchObject({ type: 'start', messageId: assistant.id });
// ...
expect(after.messages).toHaveLength(2);
```

`createUIMessageStream` and `toUIMessageStream` are both given `originalMessages: input.history` for the same reason. The types: "If they are provided, persistence mode is assumed, and a message ID is provided for the response message", and the `onEnd` event's `responseMessage` is "The message that was sent to the client as a response (including the original message if it was extended)". So the message Zuesly stores at the end is the whole continued message, not just the new parts.

`onToolCall` plays no part here. It is for tools the client runs without a person, and the guide's rule for it is to call `addToolOutput` "without `await` to avoid potential deadlocks".

### An unanswered call is closed when the owner moves on

A tool call with no result makes the history invalid for the next model call. `09-troubleshooting/21-missing-tool-results-error.mdx`: "This error occurs when you attempt to send a new message to the Large Language Model (LLM) while there are pending tool calls from a previous turn that have not yet been resolved."

This was reproduced against the bundled SDK with Zuesly's mock model: a history of user message, assistant message with `tool-askChoice` in `input-available`, and a new user message converts without complaint, and then `streamText` fails with `AI_MissingToolResultsError`, which reaches the client as `{"type":"error","errorText":"An error occurred."}`.

Zuesly's server guards against it. When a new user message arrives, `buildHistory` passes the stored thread through `closeOpenToolCalls` (`apps/api/src/services/chat.ts`) before appending:

```ts
const OPEN_TOOL_STATES = new Set(['input-streaming', 'input-available', 'approval-requested']);
// ...
return { ...rest, input: rest.input ?? {}, state: 'output-error', errorText: 'The owner moved on without answering.' };
```

Every tool part of the last assistant message that is still in one of those states becomes `output-error`, with its `approval` removed, and the changed assistant message is stored along with the new user message. The model then reads an ordinary tool error and carries on, and the owner's client shows the question or approval as closed after its next load. The integration test is "keeps the thread usable when the owner types past an unanswered question" in `apps/api/test/editing.test.ts`. A message that continues the assistant message (a tool answer or an approval response) does not go through this path, since its id is already stored.

`convertToModelMessages` also has an `ignoreIncompleteToolCalls` option (`07-reference/02-ai-sdk-ui/31-convert-to-model-messages.mdx`) that drops unresolved calls from the prompt; Zuesly does not set it, because closing the call in storage also fixes what the owner sees.

A part left in `input-streaming` by a stopped run is closed the same way.

## A tool that needs approval: deleteFile

`deleteFile` has an `execute`, so it is a server tool. The pause comes from one line in `streamText`'s options, `apps/api/src/agent/run-agent.ts`:

```ts
toolApproval: { deleteFile: 'user-approval' },
```

`03-agents/06-tool-approvals.mdx` lists the four statuses a rule can return: `'not-applicable'` (the default: run normally), `'approved'`, `'denied'`, and `'user-approval'`: "emit an approval request and wait for an explicit response." A rule can also be a function of the tool's input, or one function for all tools. The older per-tool `needsApproval` property is deprecated.

The first request ends after the approval request (captured):

```
data: {"type":"tool-input-available","toolCallId":"mock-0-call-0","toolName":"deleteFile","input":{"path":"app.js"}}
data: {"type":"tool-approval-request","approvalId":"aitxt-…","toolCallId":"mock-0-call-0"}
data: {"type":"finish-step"}
data: {"type":"finish","finishReason":"tool-calls"}
```

The part is now:

```json
{"type":"tool-deleteFile","toolCallId":"mock-0-call-0","state":"approval-requested","input":{"path":"app.js"},"approval":{"id":"aitxt-…"}}
```

The client answers with the approval's id, not the tool call's:

```tsx
addToolApprovalResponse({ id: part.approval.id, approved: true });
```

and resubmits, by hand or with the matching helper:

```ts
import { lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';

useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses });
```

The tool usage guide warns about forgetting this: "If nothing happens after you approve a tool execution, make sure you either call `sendMessage` manually or configure `sendAutomaticallyWhen`."

A chat that has both kinds of pause needs both conditions. `sendAutomaticallyWhen` takes one function, so combine them:

```ts
// Sketch.
sendAutomaticallyWhen: (options) =>
  lastAssistantMessageIsCompleteWithToolCalls(options) ||
  lastAssistantMessageIsCompleteWithApprovalResponses(options),
```

On the second request the server's `convertToModelMessages` turns the `approval-responded` part into a `tool-approval-response`, and the tool loop acts on it before asking the model anything. Captured, approved and then denied:

```
data: {"type":"start","messageId":"…"}
data: {"type":"tool-output-available","toolCallId":"mock-0-call-0","output":{"path":"app.js","deleted":true},"dynamic":false}
data: {"type":"start-step"}
```

```
data: {"type":"start","messageId":"…"}
data: {"type":"tool-output-denied","toolCallId":"mock-0-call-0"}
data: {"type":"start-step"}
```

After a denial the model is told. The conversion reference: "Denied tool approvals also produce a synthetic `tool-result` with `output: { type: 'execution-denied', reason?: string }`, so the model receives a complete tool lifecycle and can respond to the denial in the next step." Zuesly's mock model recognises that case by the missing output and answers "Understood, I left the file in place." (`apps/api/src/agent/mock/script.ts`). The approvals page also suggests an instruction so a real model does not ask again; Zuesly's instructions say "Deleting a file needs the owner's approval; say why you want it gone."

### How much the approval can be trusted

The approvals page is direct about the default: "the message history is client-controlled input ... without additional protection, a client that crafts a valid-looking approval for a schema-conforming input can bypass the human-in-the-loop step." The SDK's answer is `experimental_toolApprovalSecret`, which makes the server HMAC-sign each approval request and verify the signature when the response comes back; "The signature binds the approval to the exact tool name, tool call ID, and input arguments."

Zuesly does not set it. Its position is a little better than the guide's baseline, because history is loaded from Postgres and not from the request. But the message that carries the approval is the client's copy of the last assistant message, and `buildHistory` substitutes it for the stored one whole. A modified client could therefore approve a deletion the owner never saw, or change the path being approved. The damage is limited to the caller's own app, since `requireThread` has already checked that they may edit it, and a deletion is recoverable from the previous version. It is still the first thing to add if `toolApproval` ever guards something that matters.

## When a tool fails

A thrown error in `execute` does not fail the run. It becomes a `tool-error` in the core stream, a `tool-output-error` chunk on the wire (captured: `{"type":"tool-output-error","toolCallId":"…","errorText":"Error: No file at x","dynamic":false}`), the part moves to `output-error`, and the model gets the error as the tool's result and carries on.

The tool usage guide's "Errors" section sets the rule for the text: "By default, the client receives the same error text for a failed tool call as the model", and it warns that the text "can contain details from your server". Its advice is to throw only safe messages from `execute`. Zuesly's tools do that; the two errors they throw are written for the model to read:

```ts
if (env.mode === 'plan') throw new Error('Plan mode is read-only. Ask the owner to switch to build mode.');
// ...
if (!file) throw new Error(`No file at ${path}`);
```

Errors that are not tied to a tool call are different: "They are masked for security reasons and show up as 'An error occurred.' in the UI." The text comes from the `onError` option of whichever function converted the error into a chunk. In Zuesly that matters in a specific way. `run-agent.ts` passes `onError` to the outer `createUIMessageStream`, which handles errors thrown inside `execute`. The inner `toUIMessageStream` call has no `onError`, and a model error surfaces there, as an `error` part of `result.stream`. A captured run of that composition with the mock's deliberate failure sends `{"type":"error","errorText":"An error occurred."}`: the outer callback's special case for messages starting "The mock model" is not consulted on that path.

`redactToolErrors` and the interaction between redaction and model history are covered in the guide's "Redacting tool errors" and "Tool error text and message history" sections. The short version: if the client is shown different error text than the model received, the stored message no longer matches what the model saw, and some models reject that history. Zuesly does not redact.

## Steps in the message

A run with tool calls has more than one model call, and each begins with a `step-start` part in the message. The guide: "If you want to display boundaries between tool calls, you can use the `step-start` parts." They also make the order of a long message legible when you read stored parts: everything between two `step-start` parts came from one model call and the tools it invoked.

How many steps a run may take is the server's decision: `stopWhen: isStepCount(MAX_STEPS)` in `run-agent.ts`. [Agent and tools](../architecture/04-agent-and-tools.md) describes the loop.

## Inconsistencies met in this chapter

- `04-ai-sdk-ui/04-generative-user-interfaces.mdx` handles three states in its example; the tool usage guide says to handle all seven. The types agree with the second.
- The tool usage guide's "Tool call streaming" section says the feature is "enabled by default in AI SDK 5.0" and its code comment refers to v5; the behaviour is unchanged in the installed version, as the captured `tool-input-delta` chunks show.
- The stream protocol page omits `tool-output-error` and `tool-input-error`, the two chunks that lead to `output-error` ([chapter 2](02-wire-protocol.md#tool-chunks)).

Next: [05 Data parts and metadata](05-data-parts-and-metadata.md).
