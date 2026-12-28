# 03 Data model

Postgres holds everything that must outlive a process. The schema is one file, `apps/api/src/db/schema.ts`, written with Drizzle; the SQL it generates is in `apps/api/drizzle/`. Redis holds only what can be lost: its keys are listed in chapter [02](02-streaming-and-resume.md#the-moving-parts) and in `apps/api/src/lib/redis.ts`.

![Entity relationship diagram: orgs own apps; apps own threads, access, roadmap, files and versions; threads own messages and runs; files and versions point at blobs](images/data-model.svg)

## Ids

Every primary key except `blobs.hash` is a ULID generated in application code:

```ts
// packages/contracts/src/ids.ts
/** A ULID: 26 chars, sorts by creation time, so an id doubles as a keyset cursor. */
export function ulid(now: number = Date.now()): string {
  return encodeTime(now) + encodeRandom();
}
```

The generator lives in `packages/contracts` so both sides can use it. A message is stored under the id it arrived with: the client names the user messages it sends, and the server names each assistant message in its `start` chunk. That is what lets a continued assistant message find and replace its stored copy (chapter [02](02-streaming-and-resume.md#1-start-inside-the-request)).

## Accounts

| Table | Holds |
| --- | --- |
| `users` | One row per person: `email` (unique), `name` |
| `orgs` | A workspace: `slug` (unique), `name` |
| `org_members` | Who is in which org, with a role: `owner`, `editor` or `viewer` |

Signing in for the first time creates the user, a personal org and an `owner` membership in one transaction (`findOrCreateUser` in `apps/api/src/services/accounts.ts`). Sessions are not in Postgres. A session is a random token in a cookie, mapped to a user id in Redis with a sliding 30-day expiry (`apps/api/src/services/sessions.ts`).

Authorization reads `org_members` and nothing else:

```ts
// apps/api/src/services/authz.ts
export async function requireApp(appId: string, userId: string, min: Role = 'viewer') {
  const [app] = await db.select().from(schema.apps).where(eq(schema.apps.id, appId));
  if (!app) throw notFound('App');
  const role = await orgRole(app.orgId, userId);
  if (!role) throw notFound('App');
  if (RANK[role] < RANK[min]) throw forbidden();
  return { app, role };
}
```

A person outside the org gets 404, not 403, so an id cannot be confirmed by probing. A member with too low a role gets 403.

## Apps

| Table | Holds |
| --- | --- |
| `apps` | The app: `org_id`, `slug` (unique within the org), `name`, `description`, `head_version` |
| `app_access` | The Access screen's list: an email, a role, and `active` or `invited` |
| `roadmap_items` | The roadmap: title, description, status, position, and `source` (`agent` or `owner`) |

`app_access` records who was invited to an app. It is what the Access screen lists and edits. It is not consulted by `authz.ts`: today the role that grants access is the org membership, so an `invited` row does not by itself let anyone open the app.

`roadmap_items.source` separates what the agent wrote from what the owner wrote. The agent's `updateRoadmap` tool replaces its own items wholesale and never touches the owner's:

```ts
// apps/api/src/services/roadmap.ts
await tx.delete(schema.roadmapItems).where(and(eq(schema.roadmapItems.appId, appId), eq(schema.roadmapItems.source, 'agent')));
```

## Files: blobs, a working tree, and version manifests

An app's files are stored in three tables that work the way Git's object store, index and commits do.

| Table | Git analogue | Row |
| --- | --- | --- |
| `blobs` | Object store | `hash` (sha256 of the content, primary key), `content`, `bytes` |
| `app_files` | Working tree | `(app_id, path)` → `hash` |
| `versions` | Commits | `number`, `label`, `kind`, and `manifest`: a `{ path: hash }` object |

**Blobs are content-addressed.** Writing a file hashes its content and inserts the blob if that hash is new:

```ts
// apps/api/src/services/files.ts
async function putBlob(content: string): Promise<{ hash: string; bytes: number }> {
  const hash = hashContent(content);
  const bytes = Buffer.byteLength(content);
  await db.insert(schema.blobs).values({ hash, content, bytes }).onConflictDoNothing();
  return { hash, bytes };
}
```

Identical content is stored once, across versions and across apps. A blob is immutable: a file "changes" by pointing at a different hash.

**The working tree is what the preview serves right now.** `writeFile` upserts the `(app_id, path)` row to point at the new hash and reports whether the path was created and whether its content changed. That `changed` flag is what decides whether a tool call produces a `data-file-change` part and whether a manual save creates a version.

**A version is one row.** A snapshot copies no file content. It records which hash each path had:

```ts
// apps/api/src/services/files.ts
const [app] = await tx
  .select({ headVersion: schema.apps.headVersion })
  .from(schema.apps)
  .where(eq(schema.apps.id, appId))
  .for('update');
// ...
const manifest = Object.fromEntries(files.map((f) => [f.path, f.hash]));
const number = app.headVersion + 1;
```

The `FOR UPDATE` lock on the app row serialises snapshots, so two writers finishing together get consecutive numbers and not a unique-index error on `(app_id, number)`.

`versions.kind` says what made the snapshot.

| Kind | Made by |
| --- | --- |
| `initial` | Creating the app (an empty manifest, labelled "Blank app") |
| `ai` | An agent run that changed at least one file |
| `visual` | Applying visual edits |
| `manual` | Saving a file from the code editor, if its content changed |
| `restore` | Restoring an older version |

**Restore only moves forward.** Restoring version 3 replaces the working tree with version 3's manifest and then snapshots that as a new version labelled "Restored v3". History is never rewritten, so a restore can itself be undone.

**Reading an old version** needs no working tree. The preview can serve any version straight from its manifest:

```ts
// apps/api/src/services/files.ts
.select({ hash: sql<string | null>`${schema.versions.manifest} ->> ${path}` })
```

Two things to know about this layout:

- `app_files.hash` is a foreign key to `blobs`. The hashes inside a version's manifest are plain JSON values with no constraint, which is why the diagram draws that edge dashed.
- Nothing deletes blobs. A blob no file or version refers to stays in the table. There is no garbage collection yet.

## Chat: threads, messages, runs

| Table | Holds |
| --- | --- |
| `threads` | A conversation in an app: `title`, and `active_run_id`, the run a reconnecting client should tail |
| `messages` | One `UIMessage` per row: `id`, `role`, `parts`, `metadata`, and `seq` for order |
| `runs` | One agent turn: `status`, `model`, timestamps, `error`, and the recorded chunk log |

A message is stored in the shape the AI SDK's client uses, not in the shape the model sees. `parts` is the array `useChat` renders: text, reasoning, typed tool parts with their state, and Zuesly's persistent data parts. The model's view is derived from it on every request with `convertToModelMessages`. Storing the UI shape means the thread loads into the client with no translation.

`seq` is a `bigserial`, so order is insertion order. An upsert of an existing id keeps its `seq`:

```ts
// apps/api/src/services/messages.ts
await db
  .insert(schema.messages)
  .values(values)
  .onConflictDoUpdate({ target: schema.messages.id, set: { parts: values.parts, metadata: values.metadata } });
```

That is how an assistant message that paused on a question keeps its place in the thread when it comes back with the answer and grows.

`runs.chunks` is the stream inspector's data: every chunk the run emitted, with the time the server emitted it. The listing query leaves the column out (`RUN_COLUMNS` in `apps/api/src/services/threads.ts`) so that listing runs does not load every log.

## Why message parts are `json`, not `jsonb`

`jsonb` is the usual choice in Postgres: it is indexable and faster to query. Zuesly uses `json` for `messages.parts`, `messages.metadata`, `runs.chunks` and `versions.manifest`. The schema says why:

```ts
// apps/api/src/db/schema.ts
/**
 * `parts` and `metadata` are `json`, not `jsonb`: jsonb reorders object keys,
 * which changes the bytes of replayed tool calls and misses the provider's
 * prompt cache on every turn.
 */
```

`jsonb` stores a parsed form. It does not keep key order, duplicate keys or whitespace. `json` stores the text as written. The difference matters because stored tool inputs are sent back to the model on every later turn. Provider prompt caches match on a prefix of the prompt, so the earlier turns have to serialise to the same bytes as last time. If a tool input was generated as `{"path": …, "content": …}` and comes back from storage as `{"content": …, "path": …}`, the prefix differs from that point on and the cache misses for the rest of the conversation.

The bundled AI SDK documentation has a troubleshooting page for exactly this, `09-troubleshooting/22-prompt-cache-misses-with-stored-messages.mdx`, and recommends `json` (or text) for stored message parts.

What is given up: a `json` column cannot be indexed directly. Zuesly never needs to: messages are read by thread and order, through `messages_thread_seq_idx`. If a query into `parts` is ever needed, the same page shows the way, an expression index on the column cast to `jsonb`.

## Indexes

Every index serves a query that exists in the code. `grep -n "index(" apps/api/src/db/schema.ts` lists them.

| Index | Query it serves |
| --- | --- |
| `messages_thread_seq_idx (thread_id, seq)` | Loading a thread in order; truncating from a message on regenerate |
| `threads_app_updated_idx (app_id, updated_at)` | The thread list of an app, newest first |
| `runs_thread_started_idx (thread_id, started_at)` | The run list of a thread, newest first |
| `apps_org_slug_idx (org_id, slug)` unique | Opening an app by its URL |
| `apps_org_updated_idx (org_id, updated_at)` | The app list of an org |
| `versions_app_number_idx (app_id, number)` unique | Version list; reading a version's manifest; the uniqueness the row lock protects |
| `org_members_user_idx (user_id)` | The orgs of a signed-in user |
| `app_access_app_email_idx (app_id, email)` unique | Refusing a duplicate invite |
| `roadmap_app_position_idx (app_id, position)` | The roadmap in order |

## Deletion

Foreign keys from child to parent cascade: deleting an org deletes its apps, and deleting an app deletes its threads, messages, runs, files, versions, access rows and roadmap. The exceptions are `app_files.hash → blobs` and the `created_by → users` columns, which do not cascade, so a user who created an app cannot be deleted while it exists.
