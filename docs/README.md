# Zuesly documentation

Zuesly is an AI app builder: a chat with an agent that writes the files of a small web app, next to a live preview, a visual editor, versions, a roadmap, access, a codebase viewer and a stream inspector. These documents explain how it is built and what was learned building it.

Every statement about Zuesly's code was checked against the source and quotes it with a file path. Every statement about the AI SDK was checked against the documentation bundled in `apps/api/node_modules/ai/docs`, or against the bundled types when the documentation is silent, and says which.

## Architecture

How the system works, one subsystem per chapter. Start at [architecture/README.md](architecture/README.md).

| Chapter | What it covers |
| --- | --- |
| [01 System overview](architecture/01-system-overview.md) | The processes, the ports, the path of a request, and why generation is detached from the HTTP request |
| [02 Streaming and resume](architecture/02-streaming-and-resume.md) | The life of a run: lock, history, Redis Stream, SSE tail, finalize, resume, stop |
| [03 Data model](architecture/03-data-model.md) | The tables, content-addressed files and versions, and why message parts are `json` |
| [04 Agent and tools](architecture/04-agent-and-tools.md) | `runAgent`, the tools, approval, the browser-answered tool, the mock model, switching to a provider |
| [05 Frontend](architecture/05-frontend.md) | The web app: server and client components, and how a streamed reply becomes UI |
| [06 Preview and visual editor](architecture/06-preview-and-visual-editor.md) | The sandboxed iframe, the signed token, the postMessage bridge, server-side visual edits |
| [07 Scaling to 10k users](architecture/07-scaling-to-10k-users.md) | What is stateless, where the limits are, the known gaps, and what to add next |

## AI SDK deep dive

A learning path through Vercel AI SDK v7 with Zuesly as the worked example. Start at [ai-sdk/README.md](ai-sdk/README.md).

| Chapter | What it covers |
| --- | --- |
| [01 Mental model](ai-sdk/01-mental-model.md) | The layers a model response passes through, from provider stream parts to `UIMessage.parts` |
| [02 Wire protocol](ai-sdk/02-wire-protocol.md) | Every chunk of the UI message stream, with JSON examples |
| [03 useChat and transport](ai-sdk/03-usechat-and-transport.md) | `useChat`, `DefaultChatTransport`, sending only the last message, the status machine |
| [04 Tools and generative UI](ai-sdk/04-tools-and-generative-ui.md) | Tool part states, typed tool parts, client-side tools, approval |
| [05 Data parts and metadata](ai-sdk/05-data-parts-and-metadata.md) | Persistent and transient data parts, reconciliation by id, message metadata |
| [06 Persistence and resume](ai-sdk/06-persistence-and-resume.md) | Storing and validating messages; the SDK's resumable streams compared with Zuesly's run log |
| [07 What Zuesly does not use](ai-sdk/07-what-zuesly-does-not-use.md) | The parts of the SDK left alone, and when to reach for each |
| [08 Testing with mock models](ai-sdk/08-testing-with-mock-models.md) | Mock models in the SDK and Zuesly's deterministic mock |

## Research

| Document | What it covers |
| --- | --- |
| [Hercules teardown](research/hercules-teardown.md) | A technical teardown of the editor of hercules.app, the third-party app builder whose interface inspired Zuesly's, from observation of its public client |
| [Top 20 issues in Hercules's editor](research/hercules-top-20-issues.md) | Ranked findings from the same observation, each with evidence, a suggested fix, severity and confidence |

## Conventions

- Diagrams are hand-authored SVG files in each section's `images/` directory.
- Counts that change with the code are not written down. The text names the command that prints them.
- A statement about what the code does today is not a statement that it is right. Known gaps are listed where they apply, mostly in [architecture/07](architecture/07-scaling-to-10k-users.md).
