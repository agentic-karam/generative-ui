# 03 useChat and transport

`useChat` is a React binding over a `Chat` object. The `Chat` holds the message list and the status, reduces incoming chunks into the last assistant message ([chapter 2](02-wire-protocol.md)), and delegates all networking to a transport. Understanding the split explains most of the API: the options that shape requests belong to the transport, and the options that shape state belong to the hook.

Zuesly's chat client is not described here. This chapter covers what the SDK documents and what Zuesly's API expects from whatever client talks to it; `../architecture/05-frontend.md` describes the client that does. Code blocks marked "sketch" are illustrations, not files in the repository.

## The hook

The full reference is `07-reference/02-ai-sdk-ui/01-use-chat.mdx`. The options, grouped by what they are for:

| Option | Purpose |
| --- | --- |
| `id` | the chat's id; sent with every request and used in the resume URL. Generated when omitted |
| `messages` | initial messages, for a chat loaded from storage |
| `transport` | how requests are made. Defaults to `DefaultChatTransport` on `/api/chat` |
| `resume` | reconnect to an in-progress response on mount, and when the page becomes visible again after a network disconnect. Default false |
| `generateId` | id generator for messages and the chat |
| `messageMetadataSchema`, `dataPartSchemas` | validate `message.metadata` and `data-*` chunks as they arrive |
| `onToolCall`, `sendAutomaticallyWhen` | client-side tools and automatic resubmission ([chapter 4](04-tools-and-generative-ui.md)) |
| `onData`, `onFinish`, `onError` | callbacks |
| `throttle` | milliseconds between published message updates. React and Vue only |
| `experimental_queue` | queue messages sent while a response is in progress |
| `chat` | an existing `Chat` instance; "If provided, other parameters are ignored" |

And what it returns:

| Return | Purpose |
| --- | --- |
| `messages`, `setMessages` | the list, and a local setter that makes no request |
| `status`, `error`, `clearError` | the state machine below |
| `sendMessage(message?, options?)` | append (or replace) a user message and request a response. With no message, resubmits the current list |
| `regenerate({ messageId? })` | drop an assistant message and request it again |
| `stop()` | abort the current client request |
| `resumeStream()` | reconnect by hand |
| `addToolOutput`, `addToolApprovalResponse` | answer a tool call or an approval ([chapter 4](04-tools-and-generative-ui.md)) |
| `id` | the chat id in use |

Two things the hook does not do. It holds no input state: the reference notes that since v5 `useChat` "no longer manages input state internally", so the text field is ordinary component state and submitting is `sendMessage({ text: input })`. And it does not persist anything: a reload starts from whatever `messages` you pass in.

### Typing it

`useChat` takes the message type as its type parameter. The chatbot guide's "Type Inference for Tools" section shows `useChat<MyUIMessage>()`. With Zuesly's contract type, `useChat<ZueslyUIMessage>()` makes `message.metadata` a `MessageMetadata`, makes `part.type === 'data-file-change'` narrow `part.data`, and makes `part.type === 'tool-writeFile'` narrow `part.input` and `part.output`. The same schemas that define the type can be handed to the hook for runtime validation, because `packages/contracts/src/messages.ts` exports them:

```ts
export const dataPartSchemas = {
  'agent-phase': z.object({ phase: agentPhaseSchema, label: z.string().optional() }),
  'preview-refresh': z.object({ reason: z.string() }),
  // ...
};
```

The keys have no `data-` prefix, which is the form both `validateUIMessages({ dataSchemas })` on the server (`apps/api/src/services/chat.ts`) and `useChat({ dataPartSchemas })` on the client expect; the bundled runtime looks a chunk's schema up with `dataPartSchemas?.[chunk.type.slice(5)]`.

## The transport

`ChatTransport` is an interface with two methods (from `ai/dist`):

```ts
interface ChatTransport<UI_MESSAGE extends UIMessage> {
  sendMessages: (options: {
    trigger: 'submit-message' | 'regenerate-message';
    chatId: string;
    messageId: string | undefined;
    messages: UI_MESSAGE[];
    abortSignal: AbortSignal | undefined;
  } & ChatRequestOptions) => Promise<ReadableStream<UIMessageChunk>>;

  reconnectToStream: (options: {
    chatId: string;
    abortSignal?: AbortSignal;
  } & ChatRequestOptions) => Promise<ReadableStream<UIMessageChunk> | null>;
}
```

`04-ai-sdk-ui/21-transport.mdx` lists the implementations that ship: `DefaultChatTransport` (HTTP POST, SSE response), `TextStreamChatTransport`, `WebSocketChatTransport`, `DirectChatTransport` (calls an agent in-process, no network) and `WorkflowChatTransport` in `@ai-sdk/workflow`. Zuesly's API speaks plain HTTP and SSE, so `DefaultChatTransport` fits.

Browser code can import transports from `ai/ui` so the bundle excludes server-only code (the transport guide's note). The chatbot guide imports the same class from `ai`. Both resolve.

### What DefaultChatTransport sends

With no customisation, the POST body is (from `sendMessages` in `ai/dist/default-chat-transport-*.js`):

```js
const body = preparedRequest?.body !== void 0 ? preparedRequest.body : {
  ...resolvedBody,
  ...options.body,
  id: options.chatId,
  messages: options.messages,
  trigger: options.trigger,
  messageId: options.messageId
};
```

That is the whole conversation on every request. The chatbot guide's opening example does exactly this and the route reads `{ messages }` from the body.

### Sending only the last message

Zuesly stores the thread on the server, so sending the whole list would be wasteful and would also invite the server to trust a client's copy of history. Its request schema has no `messages` field at all. `packages/contracts/src/dto.ts`:

```ts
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

The SDK's hook for this is `prepareSendMessagesRequest`, which returns the body (and optionally headers, credentials and the URL) for one request. The chatbot guide's "Transport Configuration" section shows the pattern, and the route that goes with it:

```tsx
prepareSendMessagesRequest: ({ id, messages }) => {
  return {
    body: {
      id,
      message: messages[messages.length - 1],
    },
  };
},
```

```ts
const { id, message } = await req.json();

// Load existing messages and add the new one
const messages = await loadMessages(id);
messages.push(message);
```

Zuesly's version of that route body is `buildHistory` in `apps/api/src/services/chat.ts`. It handles one case the guide's `push` does not: the last message may be an assistant message the server already has.

```ts
const at = stored.findIndex((m) => m.id === (request.message as { id?: string } | undefined)?.id);
dropFrom = at === -1 ? undefined : stored[at + 1]?.id;
merged = at === -1 ? [...closeOpenToolCalls(stored), request.message] : [...stored.slice(0, at), request.message];
```

That case is how a client-answered tool or an approval comes back: the client changes a part of the last assistant message and calls `sendMessage()` with no argument, the hook resubmits, and "the last message" is that assistant message. See [chapter 4](04-tools-and-generative-ui.md).

A transport for Zuesly's contract therefore has two jobs: send the last message, and pass `mode` through. The trigger and the message id go through unchanged, because the schema uses the SDK's own names.

```ts
// Sketch. Zuesly's real transport is apps/web/src/features/chat/chat-transport.ts, described in ../architecture/05-frontend.md.
new DefaultChatTransport<ZueslyUIMessage>({
  api: '/api/chat',
  prepareSendMessagesRequest: ({ id, messages, trigger, messageId, body }) => ({
    body: {
      ...body, // carries { mode } from sendMessage(message, { body: { mode } })
      id,
      trigger,
      message: trigger === 'submit-message' ? messages.at(-1) : undefined,
      messageId,
    },
  }),
});
```

Per-request values such as `mode` belong in the second argument of `sendMessage`. The chatbot guide marks request-level options "Recommended" and says they "take precedence over hook-level options". They arrive in `prepareSendMessagesRequest` as `body`, already merged with any transport-level `body`.

### The trigger names disagree

The bundled docs give two different pairs of names for `trigger`:

| Source | Values |
| --- | --- |
| `ChatTransport` and `PrepareSendMessagesRequest` in `ai/dist` | `'submit-message'`, `'regenerate-message'` |
| `07-reference/02-ai-sdk-ui/01-use-chat.mdx` | `'submit-message'`, `'regenerate-message'` |
| `04-ai-sdk-ui/02-chatbot.mdx`, "Advanced: Trigger-based routing" | `'submit-user-message'`, `'regenerate-assistant-message'` |

The types are what the installed code does: `regenerate` in the bundled runtime calls `makeRequest({ trigger: "regenerate-message", ... })`. The guide's names are stale.

Zuesly's `chatRequestSchema` uses the names in the types, so a client forwards the SDK's `trigger` unchanged. A client that omits `trigger` gets the default, `submit-message`, which is correct for a submit and wrong for a regenerate.

### regenerate

`regenerate({ messageId })` in the bundled runtime slices the local list back to just before the named assistant message and makes a request with `trigger: 'regenerate-message'`. Called with no argument it targets the last message, and in that case it passes `messageId: undefined` to the transport.

Zuesly's server accepts both. `buildHistory` looks the reply up by `request.messageId` when there is one and takes the last assistant message when there is not, answers 400 `invalid_message` ("There is no reply to regenerate") when it finds none, and deletes the reply and everything after it with `truncateFrom` only after the shortened history has passed validation:

```ts
if (request.trigger === 'regenerate-message') {
  const at = request.messageId
    ? stored.findIndex((m) => m.id === request.messageId)
    : stored.findLastIndex((m) => m.role === 'assistant');
  if (at <= 0) throw new HttpError(400, 'invalid_message', 'There is no reply to regenerate');
  dropFrom = stored[at]!.id;
  merged = stored.slice(0, at);
}
```

By the time `prepareSendMessagesRequest` runs, the assistant message has already been sliced out of `messages`, so the transport cannot recover its id. The server's fallback is what makes a bare `regenerate()` work (`apps/api/test/editing.test.ts`, "regenerates the last reply when no message id is given").

## Resume

With `resume: true`, the hook calls `transport.reconnectToStream` on mount. `04-ai-sdk-ui/03-chatbot-resume-streams.mdx`: "the `useChat` hook makes a `GET` request to `/api/chat/[id]/stream` on mount to check for and resume any active streams." The default URL is built in `DefaultChatTransport` as the transport's `api` plus `/<chatId>/stream`, and a 204 means there is nothing to resume:

```js
api = appendPathToUrl(this.api, `/${encodeURIComponent(options.chatId)}/stream`);
// ...
if (response.status === 204) return null;
```

Zuesly's route is at exactly that default path, with the thread id as the chat id, so no `prepareReconnectToStreamRequest` is needed. `apps/api/src/routes/chat.ts`:

```ts
/** `useChat({ resume: true })` calls this on mount: 204 when idle, otherwise a replay of the live run. */
chatRoutes.get('/chat/:threadId/stream', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  const runId = await resumableRun(thread);
  return runId ? runStreamResponse(runId) : c.body(null, 204);
});
```

`apps/api/test/chat.test.ts` pins the idle case:

```ts
expect((await client.get(`/api/chat/${thread.id}/stream`)).status).toBe(204);
```

The resumed stream can be one of two things, and the transport must be told which. `DefaultChatTransport` has a `resumeStreamIsReplay` option, "Defaults to true. Resets the interrupted response on the first resumed start chunk and rebuilds it from the replay. Set to false for endpoints that only send the remaining chunks of the same response." Zuesly's resume endpoint tails the run log from its first entry, so it is a full replay and the default is right. The replay starts with the original `start` chunk, whose `messageId` is what lets the client replace a partial message instead of appending a duplicate.

The hook also reconnects without a remount: "when the page becomes visible again after being in the background ... This only happens when the stream was interrupted by a network disconnect." `resumeStream()` does it on demand.

[Chapter 6](06-persistence-and-resume.md) compares the storage behind the SDK's documented resume with Zuesly's.

## Stop is not disconnect

`stop()` aborts the client's fetch. Whether that stops the model depends entirely on the server.

In the simplest setup the server passes the request's abort signal to `streamText`, and a closed connection ends the generation (`06-advanced/02-stopping-streams.mdx`). That is incompatible with resuming: a reload also closes the connection, and the run a client wants to resume would be gone. The same page says so in a warning: "Stream abort functionality is not compatible with stream resumption ... Choose either abort or resume functionality, but not both."

The resume guide and `09-troubleshooting/15-abort-breaks-resumable-streams.mdx` give the way to have both: "In a resumable stream setup, client-side aborts are treated as disconnects ... To let users stop generation, add a dedicated stop endpoint that persists the partial response, cancels the active work, and clears the active stream." The two pages are consistent only if you read the first as being about the abort signal specifically.

Zuesly follows the second. Generation is detached from the request (`void produce(...)` in `apps/api/src/services/chat.ts`), a closed response only ends that response's tail of the log, and stopping is its own route:

```ts
chatRoutes.post('/chat/:threadId/stop', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'), 'editor');
  await stopRun(thread);
  return c.json({ ok: true });
});
```

So a stop button for Zuesly has to do two things: POST to the stop route so the run ends, and call `stop()` (or let the stream end) so the hook leaves the streaming state. The run then finishes with an `abort` chunk and the partial message is stored by the server's `onEnd`. [Streaming and resume](../architecture/02-streaming-and-resume.md) follows the cancel signal through Redis.

## Status

![ready, submitted, streaming and error, with the transitions between them](images/chat-status.svg)

`status` is one of four strings. The chatbot guide defines them:

- `submitted`: "The message has been sent to the API and we're awaiting the start of the response stream."
- `streaming`: "The response is actively streaming in from the API, receiving chunks of data."
- `ready`: "The full response has been received and processed; a new user message can be submitted."
- `error`: "An error occurred during the API request, preventing successful completion."

The transitions in the diagram are read from the bundled runtime (`makeRequest` in `ai/dist/ui-runtime-*.js`), which is more specific than the guide:

| From | To | Cause |
| --- | --- | --- |
| `ready`, `error` | `submitted` | `sendMessage`, `regenerate`, an automatic resubmission, or a resume that found a stream |
| `submitted` | `streaming` | the first chunk that changes the message is applied |
| `submitted`, `streaming` | `ready` | the stream ended, or `stop()` aborted it |
| `submitted`, `streaming` | `error` | the request failed, the response was not ok, an `error` chunk arrived, or the connection dropped |
| `error` | `ready` | `clearError()` |
| `ready` | `ready` | a resume attempt was answered 204 |

Consequences worth knowing:

- **A resume with nothing to resume never leaves `ready`.** `submitted` is set only after `reconnectToStream` has returned a stream.
- **`submitted` covers real work in Zuesly.** Before the first frame the server validates history, takes the thread lock and writes the run row (`startRun`). A UI that shows a pending indicator for `submitted` and the growing message for `streaming` covers both.
- **A 409 is an `error`.** Zuesly answers 409 `run_in_progress` when the thread already has a run (`startRun` in `apps/api/src/services/chat.ts`). To the hook that is a failed request: `status` becomes `error`, `error` holds it, `onError` fires.
- **A dropped connection is distinguishable.** `onFinish` receives `isAbort`, `isDisconnect` and `isError` (reference). The runtime sets `isDisconnect` for network failures and keeps the interrupted response so that a later resume can rebuild it.

The guide's examples use the status the obvious way: disable the input unless `status === 'ready'`, show Stop while `submitted` or `streaming`, show Regenerate when `ready` or `error`.

## Throttling

A fast model produces many chunks per frame of display. By default "`useChat` publishes message updates as each chunk is processed", and React may batch them. `throttle: 50` limits published updates to one per 50 ms. The guarantee that makes it safe: "Stream processing and event callbacks remain immediate, and the latest messages are published before the chat enters a terminal `ready` or `error` status." So `onData` and `onToolCall` are not delayed, and the final render is never a stale one.

The reference adds a detail for shared state: "Each `useChat({ chat })` call subscribes independently. Consumers sharing a `Chat` can display different message snapshots when they use different throttle intervals." That is the route to a transcript that renders at a relaxed rate next to an inspector that wants every chunk: one `Chat`, two subscriptions.
## Callbacks

| Callback | Fires | Use |
| --- | --- | --- |
| `onData(dataPart)` | for every `data-*` chunk, transient or not | the only place transient chunks are visible ([chapter 5](05-data-parts-and-metadata.md)) |
| `onToolCall({ toolCall })` | when a tool call's input is available | run a client-side tool ([chapter 4](04-tools-and-generative-ui.md)) |
| `onFinish({ message, messages, isAbort, isDisconnect, isError, finishReason })` | when the response has finished | follow-up work that needs the whole message |
| `onError(error)` | on a request or stream error | reporting |

The chatbot guide notes that throwing inside `onData` aborts processing: it "will trigger the `onError` callback and stop the message from being appended to the chat UI."

## Credentials

`DefaultChatTransport` takes `credentials` and `headers`, as values or as functions evaluated per request. Zuesly authenticates with an `httpOnly` session cookie (`apps/api/src/routes/auth.ts`) and the browser reaches the api through the web app's own origin (the `/api/*` rewrite in `apps/web/next.config.ts`), so chat requests are same-origin and carry the cookie with fetch's default credentials mode. A client on another origin would need `credentials: 'include'`, and the api's CORS middleware already answers for exactly one origin with credentials allowed (`cors({ origin: config.WEB_ORIGIN, credentials: true })` in `apps/api/src/http/app.ts`).

## Queueing

`experimental_queue: true` lets a user keep sending while a response runs; messages wait in `experimental_queuedMessages` and are sent one at a time. The guide lists the rules (order is kept; an error or a stop pauses the queue; "The queue lives in memory in the chat, so it is not saved and is lost on reload"). Without it, Zuesly's server is the backstop: a second POST for a thread that is generating is refused with 409. [Chapter 7](07-what-zuesly-does-not-use.md) lists queueing among the features Zuesly leaves out.

## Inconsistencies met in this chapter

- Trigger names: two pairs, described [above](#the-trigger-names-disagree).
- Stop and resume: one page says to choose one, two others describe a stop endpoint that makes both work, described [above](#stop-is-not-disconnect).
- Import path: the transport guide imports `DefaultChatTransport` from `ai/ui`; the chatbot and resume guides import it from `ai`.
- The reference describes `onToolCall` with "You must call addToolOutput to provide the tool result", which is true only for tools the client runs automatically; a tool that waits for a person is answered later, from the UI.

Next: [04 Tools and generative UI](04-tools-and-generative-ui.md).
