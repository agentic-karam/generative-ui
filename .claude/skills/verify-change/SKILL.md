---
name: verify-change
description: >
  The verification ladder for Zuesly, with the concrete commands for each rung:
  static checks, unit tests, integration tests against real Postgres and Redis,
  and browser proof. Use whenever a change is about to be called done, before a
  commit, a push or a pull request, when asked to "verify", "test this properly",
  "prove it works" or "is this ready", and when tempted to report "tests pass".
---

# Verify a change

A change is proven by the highest rung it owes, run now, on the final code, with its output shown. Lower rungs are cheap filters, not proof: a typecheck does not show a stream resumes, and a unit test does not show a button works.

## 0. Decide what is owed

```bash
git status --porcelain
git diff --name-only $(git merge-base origin/main HEAD 2>/dev/null || echo HEAD)
```

| The diff touches | Owes rungs |
| --- | --- |
| Anything | 1 |
| Logic in any package; `tools/`; `.claude/hooks/` | 1, 2 |
| `apps/api/src/{routes,http,services,db,agent}`, `apps/api/drizzle`, `packages/contracts` | 1, 2, 3 |
| `apps/web` (anything rendered or interactive), or an api change the UI shows | 1, 2, 3 if the api changed, 4 |
| Docs, comments, `.claude/` prose only | 1 (harness-lint for `.claude/`) |

`packages/contracts` is consumed by both apps, so a contracts change owes the rungs of both.

## 1. Static

```bash
pnpm typecheck
pnpm lint                                  # biome check .
node tools/structure-lint/structure-lint.mjs
node tools/harness-lint/harness-lint.mjs   # when .claude/ or tools/ changed
```

Judge each by its exit code, not its last line. Fix the code; never add an ignore, a cast or a higher cap.

## 2. Unit

```bash
pnpm --filter @zuesly/contracts test         # each touched package
pnpm --filter @zuesly/web test
pnpm test:harness                          # tools/ and .claude/hooks
```

For every test you added or changed, see it fail first: stash the fix or invert the condition, run it, restore. A test that has never failed proves nothing. For a bug, the failing test reproduces the report before the fix exists.

## 3. Integration: the api against real Postgres and Redis

```bash
node tools/doctor/doctor.mjs               # what is up, what is missing
pnpm infra:up                              # postgres :5544, redis :6390
pnpm db:migrate
pnpm --filter @zuesly/api test
```

The api tests run the real app in-process with the mock model, so they need the datastores up and migrated. Then exercise what you changed against a running server, because in-process tests skip the network, the SSE framing and the proxying:

```bash
pnpm --filter @zuesly/api dev                # api on :4210
curl -sS -i http://localhost:4210/healthz
curl -sS -N -X POST http://localhost:4210/api/<route> -H 'content-type: application/json' -b <cookie jar> -d '<body>'
```

For a stream change, prove each of these with `curl -N` or a test, and show the output:

- a full run ends with the finish part, and the message is stored (read it back through the api);
- cut the connection mid-stream (Ctrl-C the curl), reconnect: the stream resumes and still persists at the end;
- call the stop route: the run ends and the model request is aborted;
- a second send while a run is active is refused.

For a migration: run it on a database that holds data from the previous schema, and confirm the previous code still works against the new schema.

## 4. Browser

Use the `browser-proof` skill. Needs the full stack: `pnpm infra:up && pnpm dev` (web on :3210). Drive every flow the change affects, in both themes and at a narrow width, and capture a screenshot of each state, the console and the failed-request list. A hydration warning or a console error is a failure.

## Traps

- **Stale server.** A dev server started before your edit to env, config or `packages/contracts` may still serve old code. Restart it and say which process you tested.
- **Stale datastore.** A failing test can be a leftover lock or rate-limit key from an aborted run. Delete the keys you created by name; never flush Redis.
- **Mock vs real model.** Rungs 3 and 4 use `ZUESLY_MODEL=mock`. A change to provider wiring, model ids or provider options is not proven by the mock: say so, and ask the owner to run it with a real key.
- **Green from cache.** Re-run after the last edit. A result from before the final change is not evidence for the final change.
- **Port taken.** If the doctor says a port is held by something else, find out what before starting a second server on another port and testing the wrong one.

## Report

One line per rung, in the pull request's Verification section and in your final message:

```
- Typecheck and lint: `pnpm typecheck && pnpm lint && node tools/structure-lint/structure-lint.mjs` clean at <sha>
- Unit: `pnpm --filter @zuesly/web test` 42 passed; new test seen failing first
- Integration: `pnpm --filter @zuesly/api test` 18 passed; resume and stop shown with curl (output below)
- Browser: chat send, stop, reload-resume in light/dark at 1440 and 390; screenshots below; console clean
```

Use `not owed: <reason>` for a rung the change does not reach. Say plainly what did not run, what you could not run, and what is only partly covered. Never write "should work".
