# Zuesly

An AI app builder: describe an app, watch an agent write it, and see it run next to the
conversation. Zuesly is a study project with two goals. One is a production-shaped app builder
(chat, live preview, visual editor, versions, access, codebase). The other is to understand
the Vercel AI SDK v7 from the wire up, so the app ships with tools for looking at its own
stream.

![The AI Editor: chat on the left, live preview on the right](docs/images/editor.png)

## Run it

Requires Node 24, pnpm 11 and Docker.

```sh
pnpm install
pnpm infra:up        # Postgres on 5544, Redis on 6390
pnpm db:migrate
pnpm dev             # web on http://localhost:3210, api on http://localhost:4210
```

Sign in with any name and email. No API key is needed: the default model is a deterministic
mock that streams reasoning, text and tool calls the way a real model does. To use a real
model, copy `.env.example` to `.env.local` and set `ZUESLY_MODEL` and its provider key.

The whole stack in containers:

```sh
PREVIEW_SECRET=$(openssl rand -base64 32) pnpm stack:up
```

## What is in it

<!-- prettier-ignore -->
| Section | What it does |
| --- | --- |
| AI Editor | Chat with the agent. Replies stream as text, reasoning, tool cards and checkpoints. Resumes after a reload, stops on request, queues messages sent mid-run. |
| Visual Editor | Click an element in the preview, change its text, colours and spacing, save as a version. |
| Files & Media | The app's working tree, with upload. |
| Roadmap | What the agent plans to build, plus the owner's own items. |
| Versions | Every snapshot, previewable and restorable. |
| Users & Access | Invite editors and viewers. |
| Codebase | File tree and server-highlighted source, with inline editing. |
| Stream Inspector | Every chunk of a run: what was sent, what it is, what the client did with it. Replay any recorded run chunk by chunk. |
| Component Library | Every generative component in every state, and a playground that assembles a message from a stream. |

![The Stream Inspector replaying a recorded run](docs/images/inspector.png)

Things to try in the chat, each exercising a different part of the protocol:

- `Build a todo list for my week` streams tool input, so files appear as they are written.
- `Make the accent colour teal` reads a file, then edits it.
- `Ask me what kind of app to build` pauses on a tool the browser answers.
- `Remove the script file` asks for approval before a destructive tool runs.
- Reload the page mid-reply: the stream resumes from the server's log.

## How it is built

```
apps/web            Next.js 16 App Router. Server Components fetch; client features render the stream.
apps/api            Hono on Node. Agent loop, Postgres (Drizzle), Redis, preview server.
packages/contracts  zod schemas and the typed UI message both apps share.
tools/              Structure lint, commit lint, doctor and the other harness checks.
docs/               Architecture, the AI SDK deep dive, and research notes.
```

The one decision everything else follows from: **a run is not tied to the HTTP request that
started it.** The agent writes UI message chunks to a Redis Stream; the POST response and any
later reconnect both read that stream from the start. That is what makes resume, stop from
another tab, and exact replay possible.

## Read next

<!-- prettier-ignore -->
| Document | For |
| --- | --- |
| [docs/architecture](docs/architecture/README.md) | System overview, streaming and resume, data model, agent and tools, frontend, preview security, scaling |
| [docs/ai-sdk](docs/ai-sdk/README.md) | The AI SDK v7 as a learning path: wire protocol, `useChat`, tools, data parts, persistence, and what Zuesly does not use |
| [docs/research/hercules-teardown.md](docs/research/hercules-teardown.md) | How an existing AI app builder's editor works, from observing its client |
| [docs/research/hercules-top-20-issues.md](docs/research/hercules-top-20-issues.md) | Twenty issues found in that editor, ranked, with fixes |
| [CLAUDE.md](CLAUDE.md) | Working rules for agents and people in this repository |

## Checks

```sh
pnpm check           # lint, structure, typecheck, tests
pnpm test:harness    # the harness's own tests
pnpm doctor          # is the local environment ready
```

The api tests run the real app against Postgres and Redis, so `pnpm infra:up` comes first.
