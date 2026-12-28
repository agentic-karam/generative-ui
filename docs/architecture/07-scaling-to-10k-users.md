# 07 Scaling to 10k users

This chapter reasons about load from the code. Nothing here was measured: there is no load test in the repository, and the default model is a mock that costs nothing and answers instantly. Where a number appears it is either a constant in the source, or an assumption that is labelled as one. Treat the conclusions as where to look first, and measure before acting on them.

![A load balancer in front of stateless web and api replicas, with Redis and Postgres behind them; dashed boxes are pieces to add](images/scaled-deployment.svg)

## What "10k users" loads

Registered users cost rows. What costs capacity is what happens at the same moment:

| Driver | Why it matters |
| --- | --- |
| Concurrent runs | Each holds a producer in an api process, a provider connection, and writes to Redis for every chunk |
| Open tails | Each is a long-lived HTTP response through the web server and the api |
| Chunks per second, summed over runs | Each is one Redis transaction and one pub/sub message delivered to every api process |
| Bytes per run | Held in Redis for an hour, then in Postgres for good |
| Thread length | The whole thread is loaded, validated and sent to the model on every turn |

To make the reasoning concrete, the examples below use one assumed moment: 10,000 registered users, 500 with the editor open, 50 runs generating at once, a run lasting two minutes and emitting 50 chunks a second. These are assumptions for arithmetic, not observations. Substitute your own.

## What is stateless

| Piece | State held in the process | Consequence |
| --- | --- | --- |
| Web (Next.js) | None. No database or Redis client | Add replicas freely |
| Api request handlers | None. The session is a Redis lookup per request | Any replica can serve any request, no sticky sessions |
| Api SSE tail | A cursor, a timer and an event listener | Any replica can serve a resume; a dropped tail is re-created by the next request |
| Api stop | None. The signal travels by pub/sub | A stop can land on any replica |
| **Api run producer** | **The model call, the tool loop, the abort controller** | **A run lives and dies with one process** |

Everything except the producer scales by adding replicas behind a load balancer. The producer is the part chapter [01](01-system-overview.md#why-generation-is-detached-from-the-http-request) detached from the request, and it is still attached to a process.

## Connections

**Redis: two per api process.** One for commands and one for the subscription, however many streams are open (`apps/api/src/services/run-log.ts`, and chapter [02](02-streaming-and-resume.md#why-pubsub-and-not-xread-block)). With `XREAD BLOCK` the assumed moment would need a connection per open tail. With pub/sub, four replicas need eight.

All commands of a process share one connection. A slow command delays every tail and every request on that replica, so the code avoids them: reads are bounded (`XRANGE … COUNT 500`), and the only unbounded read is the single `XRANGE - +` at finalize.

**Postgres: ten per api process.**

```ts
// apps/api/src/db/client.ts
/**
 * One pool per process. `max` is deliberately small: ten api replicas at 10
 * connections each already fill a default Postgres, and past that the answer
 * is PgBouncer, not a bigger number here.
 */
export const sql = postgres(config.DATABASE_URL, { max: 10, idle_timeout: 30 });
```

A run does not hold a connection while the model thinks. It takes one for each short query: a handful at start, one or two per tool call, a few at finalize. The longest transaction is the version snapshot, which locks one app row. So ten connections serve far more than ten concurrent runs, and the pool is sized for bursts of short queries. The number to watch is replicas × 10 against the server's `max_connections`; when it gets close, put a pooler in front.

**HTTP: two hops per stream.** A chat response goes browser → Next → api, so each open tail is a socket on a web process and a socket on an api process. At scale, route `/api/*` to the api at the load balancer and keep the rewrite for development. The api already sends what a proxy needs: no compression on the way, `x-accel-buffering: no`, and a keepalive comment every 15 seconds. The load balancer's idle timeout has to be longer than that interval.

## Redis: writes, fan-out and memory

**Writes.** Every chunk is one `MULTI` of `XADD`, `EXPIRE` and `PUBLISH`, awaited before the next chunk is pulled. Under the assumed moment that is 50 × 50 = 2,500 small transactions a second. That is a modest rate for one Redis instance; `redis-benchmark` against your own instance says how modest. A run's throughput is bounded by one round trip per chunk, which also gives it backpressure. If the round trip ever dominates, batch several chunks into one transaction.

**Fan-out.** Ticks go to one global channel:

```ts
// apps/api/src/services/run-log.ts
const TICK = 'zuesly:run-tick';
```

Every api process receives every tick of every run and discards the ones with no local listener. The cost per process grows with total chunk rate, not with what that process serves. It is cheap per message and fine at the assumed moment. When it shows up in a profile, subscribe per run on demand, or use sharded pub/sub on a cluster.

**Memory.** This is the first limit the current settings will hit. A run stream lives for an hour after its last append:

```ts
// apps/api/src/lib/redis.ts
export const TTL = {
  sessionSec: 60 * 60 * 24 * 30,
  runStreamSec: 60 * 60,
  threadLockSec: 60 * 10,
} as const;
```

A run that writes files carries their content in its chunks: once as streamed input deltas and once in the completed tool input. Suppose a run log averages half a megabyte. Fifty concurrent two-minute runs is 1,500 runs an hour, so about 750 MB of streams at steady state, against the 256 MB the development compose file gives Redis.

What happens at the limit follows from the eviction policy:

```yaml
# docker-compose.yml
# No eviction: thread locks, sessions and live run streams must not vanish under memory pressure.
command: ['redis-server', '--maxmemory', '256mb', '--maxmemory-policy', 'noeviction', '--appendonly', 'no']
```

With `noeviction` Redis keeps every key and refuses writes once it is full. Nothing that exists is lost: a session, a thread lock and a live run stream all stay until their TTL. What fails is the next write. An append to a run log rejects, the producer's `catch` records that run as `failed`, a new sign-in cannot store its session, and a new run cannot take its lock. A full Redis is therefore an outage for new work, which is visible and recoverable, where eviction would have dropped a lock or a live stream silently.

Three changes, in order of value:

1. Shorten the stream TTL once a run is finalized. By then the log is in Postgres, and the stream is only needed for tails that are still draining. Minutes, not an hour.
2. Keep sessions and locks on a Redis of their own, so run logs filling memory cannot stop sign-ins and new runs.
3. Size memory from measured run-log sizes. `runs.chunk_count` and the size of `runs.chunks` are already stored per run.

## Postgres: growth

| Table | Grows with | Note |
| --- | --- | --- |
| `messages` | Turns | Each row holds a full `UIMessage`; tool parts include file contents the model wrote |
| `runs` | Turns | `chunks` holds the entire stream. Listing runs skips the column |
| `blobs` | Distinct file contents | Deduplicated by hash, never deleted |
| `versions` | Runs and edits | One row each; the manifest is a small object |

Two things grow without bound per thread. `loadMessages` reads the whole thread on every turn, and the whole thread is validated, converted and sent to the model. A long thread makes every turn slower and more expensive, and will eventually exceed a model's context. There is no pagination, summarisation or pruning yet. And a file's content is stored several times over: in the blob, in the assistant message's tool part, and twice in the run's chunk log.

## Rate limits

```ts
// apps/api/src/services/rate-limit.ts
const SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('TTL', KEYS[1])}`;
```

A fixed-window counter in one script, so a counter can never exist without an expiry. It is applied in three places.

| Scope | Key | Limit |
| --- | --- | --- |
| `chat` | user id | 30 per minute |
| `create-app` | user id | 20 per hour |
| `login` | email | 10 per minute |

What this does not cover:

- A fixed window allows a burst of twice the limit across a window boundary.
- There is no limit per org, per IP, or on total concurrent runs. Thirty runs a minute per user is a ceiling on requests, not on spend.
- The preview route, file saves, visual edits and the resume endpoint are unlimited.
- There is no token or cost budget. With a real provider, the provider's own rate limit becomes the effective global limit, and it fails runs instead of queueing them.

## The one-run-per-thread lock

The lock holds for a live run of any length and has one known weakness.

```ts
// apps/api/src/services/run-lock.ts
return (await redis.set(keys.threadLock(threadId), runId, 'EX', TTL.threadLockSec, 'NX')) === 'OK';
```

What it gets right: acquisition is atomic, the value identifies the holder, release is compare-and-delete, and a failure before the producer starts releases it.

The producer keeps the lock for as long as it is alive:

```ts
// apps/api/src/services/chat.ts
const keepLock = setInterval(() => void refreshThreadLock(thread.id, runId).catch(() => {}), LOCK_REFRESH_MS);
```

`refreshThreadLock` (`apps/api/src/services/run-lock.ts`) is a compare-and-expire script: it resets the TTL to 10 minutes only while the lock still names this run. `LOCK_REFRESH_MS` is 60 seconds, so a run of any length keeps its lock, and it would take ten missed refreshes in a row to lose it.

**Known gap: a crash holds the thread for up to 10 minutes.**

| Situation | What happens |
| --- | --- |
| The producing process dies | Refreshing stops and the lock stays until it expires. For up to 10 minutes the thread answers 409 to new messages, and a resume tails a stream nobody is writing, receiving keepalives. After that, the next resume closes the run out as `failed` |
| Redis is unreachable for longer than the TTL while a run is producing | The lock expires under a live run. A new message can start a second run on the thread, and a resume marks the first one `failed`; the first overwrites that status when it finalizes |

The TTL is long so that a blip in refreshing cannot cost a live run its lock, and that is why crash recovery is slow. A shorter TTL with a faster refresh would free a crashed thread sooner. A guard in `finalize`, so a run that lost its lock cannot overwrite the state of the run that replaced it, would close the second row.

## Horizontal scaling and deploys

Adding api replicas works today for everything that is request-shaped. Two things need care when a replica goes away.

**Runs in progress.**

```ts
// apps/api/src/server.ts
/** Stop taking connections, stop and record the runs this process owns, then close the stores. */
async function shutdown(signal: string) {
  logger.info({ signal }, 'shutting down');
  void drainRuns();
  server.close(async () => {
    await drainRuns();
    await Promise.allSettled([sql.end({ timeout: 5 }), redis.quit()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref();
}
```

`drainRuns` (`apps/api/src/services/chat.ts`) aborts every run this process is producing and waits until each has been finalized: the partial reply is stored, the run is recorded as `stopped`, the lock is released and the end marker is written, so open tails close and the HTTP server can finish closing. A deploy therefore leaves no orphaned run and no held lock. It still ends the work: the owner sees a reply that stopped and has to send the message again. Runs are not handed to another replica, and a process killed without a signal, or one that needs more than the 25-second limit, leaves its runs to the lock expiry described above.

**Errors outside a request.** The producer is detached from the request, so nothing awaits it. Its `finally` closes the run out inside its own `try`/`finally` (the lock is released and the end marker written even if a database write rejects), and the call site attaches a `catch` that logs: `void produce(…).catch(…)`. A failure while closing a run out is logged with the run id and does not become an unhandled rejection, which Node would treat as an uncaught exception and end the process.

## What to add next

In the order that removes the most risk first.

1. **A finalize guard and a shorter lock TTL.** Small, and it closes the gaps in the lock table above.
2. **A queue and a worker pool for runs.** `POST /api/chat` would enqueue a run and tail it; workers would pull runs, produce, heartbeat and finalize. The tail and the Redis Stream do not change, which is the benefit of having detached generation already. This gives graceful drains on deploy, concurrency limits per org and globally, retries for runs whose worker died, and scaling on run count independently of connection count.
3. **A real preview origin.** Serve `/preview/*` from its own registrable domain, and add `script-src`/`img-src`/`default-src` so the policy matches the "no network" rule (chapter [06](06-preview-and-visual-editor.md#limits)). Static, versioned preview content can then sit behind a CDN, keyed by blob hash.
4. **Object storage for blobs and archived run logs.** File bodies and chunk logs are write-once and read-rarely. Move them out of Postgres, keep hashes and metadata in rows, and add garbage collection for blobs nothing references.
5. **Observability.** Today there is structured logging with the run id and two health endpoints. Add tracing per run and per step (the SDK documents OpenTelemetry integration in `03-ai-sdk-core/60-telemetry.mdx`), and metrics that match the limits in this chapter: runs in flight, time to first chunk, chunk lag between append and tail, lock age, Redis memory and evictions, Postgres pool wait time, provider errors and token usage per org.
6. **Budgets.** Per-org concurrency and token limits, a sliding-window limiter, and limits on the unprotected routes.
7. **History management.** Paginate what the client loads, and prune or compact what the model is sent (the SDK documents `pruneMessages` and compaction in `07-reference/02-ai-sdk-ui/32-prune-messages.mdx` and `03-ai-sdk-core/22-compaction.mdx`).
8. **Redis hygiene.** Shorter stream TTL after finalize, sessions and locks on their own instance, per-run tick channels.
9. **Real sign-in.** `POST /api/auth/login` takes an email at its word, as its comment says. The session mechanics behind it are meant to stay; the route is the part to replace.

## Summary

| Area | Holds at the assumed moment? | First thing to break |
| --- | --- | --- |
| Web and api request handling | Yes, add replicas | Nothing structural |
| Redis connections | Yes, two per process | Nothing structural |
| Redis write rate | Likely, measure it | Round trip per chunk |
| Redis memory | No, with a 1-hour stream TTL and 256 MB | Writes refused: runs fail, no new sessions or runs |
| Postgres connections | Yes until replicas × 10 nears the limit | Pool waits |
| Postgres size | Grows without bound | Blobs, chunk logs, long threads |
| Thread lock | Yes while the producer lives | A crashed producer holds its thread for up to 10 minutes |
| Deploys | Partly | Every in-flight run is stopped and recorded, not handed over |
| Cost control | No | No budgets, no concurrency cap |
