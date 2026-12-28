# 01 System overview

![The browser, the Next.js web server, the Hono api, Postgres, Redis and the language model, with the paths between them](images/system-overview.svg)

## The pieces

| Piece | Local address | Role |
| --- | --- | --- |
| Web | `http://localhost:3210` | Next.js. Renders pages, proxies `/api/*` to the api. Holds no database or Redis client |
| Api | `http://localhost:4210` | Hono. Everything with state behind it: auth, apps, chat, files, versions, the preview |
| Postgres | `localhost:5544` | Durable state: accounts, apps, threads, messages, runs, files, versions |
| Redis | `localhost:6390` | Short-lived state: sessions, the live run streams, thread locks, rate counters, pub/sub |
| Model | in process, or a provider | The mock model by default, or Anthropic, OpenAI or the AI Gateway |

`pnpm infra:up` starts Postgres and Redis from `docker-compose.yml`; `pnpm dev` starts both apps. The api's ports and addresses are defaults in one schema:

```ts
// apps/api/src/config.ts
PORT: z.coerce.number().default(4210),
DATABASE_URL: z.string().default('postgres://zuesly:zuesly@localhost:5544/zuesly'),
REDIS_URL: z.string().default('redis://localhost:6390'),
/** Where the browser reaches the web app; the only origin CORS and cookies trust. */
WEB_ORIGIN: z.string().default('http://localhost:3210'),
/** Where the browser reaches this api directly: the sandboxed preview iframe loads from it. */
PUBLIC_API_ORIGIN: z.string().default('http://localhost:4210'),
```

Env is read once, in that file. Nothing else in the api touches `process.env`, apart from the tests, which set a variable before the app boots.

## The api's route table

```ts
// apps/api/src/http/app.ts
app.use('/api/*', cors({ origin: config.WEB_ORIGIN, credentials: true }));

app.get('/healthz', (c) => c.json({ ok: true }));
app.get('/readyz', async (c) => {
  await Promise.all([sql`select 1`, redis.ping()]);
  return c.json({ ok: true });
});

app.route('/api/auth', authRoutes);
app.route('/api', appRoutes);
app.route('/api', chatRoutes);
app.route('/preview', previewRoutes);
```

Two families of routes exist, and they authenticate differently.

- `/api/*` needs a session. `requireUser` reads the `zuesly_session` cookie, looks the token up in Redis and puts the user id on the request (`apps/api/src/http/context.ts`). Every app, thread or org read then goes through `apps/api/src/services/authz.ts`, which answers 404 to a stranger so ids cannot be probed.
- `/preview/:token/*` has no session. The signed token in the path is the grant. Chapter [06](06-preview-and-visual-editor.md) explains why.

`/healthz` says the process is up. `/readyz` says it can reach Postgres and Redis, which is the one a load balancer should use.

## How a request travels

The browser never calls the api's port for `/api/*`. It calls its own origin, and Next forwards the request:

```ts
// apps/web/next.config.ts
// The api's SSE responses pass through this server; gzip would hold chunks back until a buffer fills.
compress: false,
async rewrites() {
  return [{ source: '/api/:path*', destination: `${API_INTERNAL_URL}/api/:path*` }];
},
```

This has three consequences.

1. **The session cookie is first-party.** The api sets `zuesly_session` as `httpOnly`, `SameSite=Lax` (`apps/api/src/routes/auth.ts`). Because the browser sees it as a cookie of the web origin, it rides along on every `/api/*` fetch with no CORS preflight and no third-party cookie rules. The CORS middleware in the api only matters to a client that calls port 4210 directly.
2. **Streaming passes through the web server.** A chat response is a long-lived `text/event-stream`. Compression is off in Next so frames are not held back, and the api adds `x-accel-buffering: no` for any nginx-style proxy on the way (`apps/api/src/http/sse.ts`).
3. **Server components skip the rewrite.** A server component calls the api over the internal address and forwards the visitor's cookie itself (`apps/web/src/lib/api/server.ts`). The web server holds no credentials of its own.

The preview iframe is the exception: it loads from the api's public origin directly, with a token and no cookie. It is drawn in amber in the diagram because everything inside it is untrusted.

## Why generation is detached from the HTTP request

The obvious way to build chat with the AI SDK is to call `streamText` inside the route handler and return its stream as the response. The model then runs exactly as long as the response is open. That couples three things that should not be coupled:

- **A closed tab would stop the agent.** The agent in Zuesly writes files and snapshots a version. A reload halfway through must not leave a half-built app, and must not waste the tokens already spent.
- **A reconnect would have nothing to read.** If the response is the only copy of the stream, a second request cannot get the chunks the first one already consumed.
- **Stop would be ambiguous.** A dropped connection and a deliberate stop would look identical to the server.

So Zuesly splits the two. `POST /api/chat` starts a run and returns immediately with a response that only *reads*:

```ts
// apps/api/src/services/chat.ts
void produce({ ...input, runId, history }).catch((error) => {
  logger.error({ err: error, runId }, 'run could not be closed out');
});
return runId;
```

```ts
// apps/api/src/routes/chat.ts
const runId = await startRun({ thread, app, userId, request });
return runStreamResponse(runId);
```

`produce` is not awaited. It drives the model and appends every UI message chunk to a Redis Stream. `runStreamResponse` tails that stream from its first entry. The request that started the run and a request that reconnects an hour later use the same reader, so resume is not a special case. Stopping is an explicit message on a pub/sub channel, never inferred from a disconnect.

The cost is that a run is now owned by a process, not by a request, and a process can die. Chapter [02](02-streaming-and-resume.md) follows a run through its whole life, and chapter [07](07-scaling-to-10k-users.md) lists what the current design does not handle.

## What is shared between the apps

Only `packages/contracts`. It holds zod schemas and the types inferred from them, and imports nothing but `zod` and types from `ai`, so it runs in the browser. The api parses request bodies with these schemas (`body(c, schema)` in `apps/api/src/http/context.ts`), attaches `execute` functions to the tool schemas, and validates stored messages against them. The web app renders from the same types. The typed chat message is defined there once:

```ts
// packages/contracts/src/messages.ts
export type ZueslyUIMessage = UIMessage<MessageMetadata, ZueslyDataParts, ZueslyUITools>;
```
