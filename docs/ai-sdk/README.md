# The AI SDK, read through Zuesly

A learning path through Vercel AI SDK v7 (`ai@7`, `@ai-sdk/react@4`) that uses Zuesly's own code as the worked example. Each chapter states what the SDK does, shows where the bundled documentation says so, and shows the lines in Zuesly that depend on it.

## How to read it

Read the chapters in order the first time. Chapters 1 and 2 are the foundation: every later chapter assumes you can name the four shapes a model response passes through and can read a UI message stream frame by frame.

| Chapter | What you will be able to do afterwards |
| --- | --- |
| [01 Mental model](01-mental-model.md) | Name the four shapes of a response (provider stream parts, core stream parts, UI message chunks, message parts) and say which function turns one into the next |
| [02 Wire protocol](02-wire-protocol.md) | Read an SSE capture of a chat response and say what each frame does to the message |
| [03 useChat and transport](03-usechat-and-transport.md) | Configure `useChat` and `DefaultChatTransport` against an API that stores the thread itself, and predict `status` at any moment |
| [04 Tools and generative UI](04-tools-and-generative-ui.md) | Render a component per tool part state, answer a tool from the browser, and run an approval |
| [05 Data parts and metadata](05-data-parts-and-metadata.md) | Choose between a persistent part, a transient part and message metadata for a piece of server state |
| [06 Persistence and resume](06-persistence-and-resume.md) | Store and validate messages, and compare the SDK's documented resumable streams with Zuesly's Redis Streams run log |
| [07 What Zuesly does not use](07-what-zuesly-does-not-use.md) | Recognise the parts of the SDK that Zuesly leaves alone and know when to reach for each |
| [08 Testing with mock models](08-testing-with-mock-models.md) | Drive the whole stack from a deterministic model with no provider behind it |

## Sources, and how far to trust each

Every claim about the SDK in these chapters was checked against one of three things, and the text says which.

1. **The bundled docs**, `apps/api/node_modules/ai/docs/`. They ship inside the `ai` package, so they match the installed version. Paths in the chapters are relative to that directory, for example `04-ai-sdk-ui/50-stream-protocol.mdx`.
2. **The bundled types**, `apps/api/node_modules/ai/dist/*.d.ts` and `apps/api/node_modules/@ai-sdk/provider/dist/index.d.ts`. Used where the docs are silent or disagree with each other. Find a type with `grep -n "type UIMessageChunk" apps/api/node_modules/ai/dist/*.d.ts`.
3. **A captured stream.** Frames marked "captured" came from running Zuesly's mock model (`apps/api/src/agent/mock/model.ts`) through `streamText` and `toUIMessageStream` with stand-in tools, outside the api. They show what the SDK emits for that model, with ids shortened.

The docs are not fully consistent with the types or with each other. Each chapter ends its SDK sections with the inconsistencies it met; the ones that change how you write code are:

- the request `trigger` is `'submit-message' | 'regenerate-message'` in the types and the `useChat` reference, but `'submit-user-message' | 'regenerate-assistant-message'` in the chatbot guide ([chapter 3](03-usechat-and-transport.md#the-trigger-names-disagree));
- the stream protocol page lists no `tool-input-error` or `tool-output-error` chunk, and the types and a captured stream have both ([chapter 2](02-wire-protocol.md#tool-chunks));
- one page says stopping and resuming cannot be combined, another says how to combine them ([chapter 3](03-usechat-and-transport.md#stop-is-not-disconnect)).

## Where Zuesly's side lives

| Concern | File |
| --- | --- |
| The agent run: `streamText`, the outer `createUIMessageStream`, data parts, metadata | `apps/api/src/agent/run-agent.ts` |
| Tool definitions and their `execute` functions | `apps/api/src/agent/tools.ts` |
| Tool schemas, data part schemas, the `ZueslyUIMessage` type | `packages/contracts/src/tools.ts`, `packages/contracts/src/messages.ts` |
| The chat request body | `chatRequestSchema` in `packages/contracts/src/dto.ts` |
| History building, validation, detached production | `apps/api/src/services/chat.ts` |
| SSE framing and the run log | `apps/api/src/http/sse.ts`, `apps/api/src/services/run-log.ts` |
| The mock model | `apps/api/src/agent/mock/` |

The architecture chapters describe the same code from the system's side: [streaming and resume](../architecture/02-streaming-and-resume.md) and [agent and tools](../architecture/04-agent-and-tools.md). The browser side of chat is described in `../architecture/05-frontend.md`; these chapters describe the client only as far as the SDK documents it and Zuesly's API contract constrains it.
