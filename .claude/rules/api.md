---
paths:
  - "apps/api/src/**/*.ts"
  - "apps/api/drizzle/**"
  - "apps/api/drizzle.config.ts"
---

# API

## Layers

- `routes/` are thin: parse the request with a contracts schema, check the session and authorisation, call one service, shape the response. No query, Redis call or model call in a route.
- `services/` hold the logic and own their tables and keys. `agent/` holds tools, the model registry and the mock model. `lib/` is infrastructure with no product knowledge. `http/` is app wiring and middleware.
- Dependencies point one way: routes → services → db / lib. A service never imports a route.

## Boundaries

- Parse every input with zod: body, query, params, headers you read, Redis payloads, model output. Respond with the DTO schema from contracts, so a stray column cannot leak.
- Errors leave as one JSON shape with a stable `code`. Never return a stack, a SQL message or a provider error body to the client; log it with the request id instead.
- Env is read only in `src/config.ts`. A new variable is declared there with its schema. No default for a real credential.

## Postgres and Drizzle

- Change `src/db/schema.ts`, then generate: `pnpm --filter @zuesly/api db:generate`. Never hand-write or edit a generated migration or `drizzle/meta`; a committed migration is frozen, so fix forward with a new one.
- A migration must be safe while the previous code is still running: add nullable or defaulted columns first, backfill, then tighten. Dropping or renaming is its own later migration.
- Every query is scoped by owner in its `where` clause, not filtered afterwards. Multi-statement writes run in one transaction, and every statement inside uses the transaction handle.
- Select the columns you need. Index what you filter and order by. Page by keyset, not `OFFSET`.

## Redis

- Keys are built by one function per kind, never by ad-hoc string concatenation, in the form `zuesly:<kind>:<id>[:<part>]`.
- Every key has a TTL, set in the same command that writes it (`SET ... EX`, or `EXPIRE` in the same `MULTI`). The instance evicts volatile keys only, so a key without a TTL is a leak.
- Locks are `SET NX EX` with a token, released by a compare-and-delete script. Never `DEL` a lock you may no longer hold.
- Redis is a cache and a coordination point. Anything that must survive a restart is also in Postgres.

## Rate limiting and cost

- Every route that starts a model run or writes is rate-limited per account, in `services/rate-limit.ts`, before any work starts. Answer 429 with `Retry-After`.
- One active run per thread, held by the run lock. Runs have a step budget and a wall-clock timeout, and both abort the model request.

## Streaming

- SSE responses go through `http/sse.ts`. Send a heartbeat so proxies keep the connection, and stop writing when the client is gone without stopping the run (see `ai-sdk` rule).
- Log with the shared logger: structured fields, a request id, no message text, no prompt, no secret.
