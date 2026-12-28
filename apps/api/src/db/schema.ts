import {
  bigserial,
  index,
  integer,
  json,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const createdAt = timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  createdAt,
});

export const orgs = pgTable('orgs', {
  id: text('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  createdAt,
});

export const orgMembers = pgTable(
  'org_members',
  {
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: text('role').$type<'owner' | 'editor' | 'viewer'>().notNull(),
    createdAt,
  },
  (t) => [primaryKey({ columns: [t.orgId, t.userId] }), index('org_members_user_idx').on(t.userId)],
);

export const apps = pgTable(
  'apps',
  {
    id: text('id').primaryKey(),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    headVersion: integer('head_version').notNull().default(0),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt,
    updatedAt,
  },
  (t) => [uniqueIndex('apps_org_slug_idx').on(t.orgId, t.slug), index('apps_org_updated_idx').on(t.orgId, t.updatedAt)],
);

export const appAccess = pgTable(
  'app_access',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').$type<'owner' | 'editor' | 'viewer'>().notNull(),
    status: text('status').$type<'active' | 'invited'>().notNull(),
    createdAt,
  },
  (t) => [uniqueIndex('app_access_app_email_idx').on(t.appId, t.email)],
);

export const threads = pgTable(
  'threads',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** The run a reconnecting client should tail; null when nothing is generating. */
    activeRunId: text('active_run_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt,
    updatedAt,
  },
  (t) => [index('threads_app_updated_idx').on(t.appId, t.updatedAt)],
);

/**
 * `parts` and `metadata` are `json`, not `jsonb`: jsonb reorders object keys,
 * which changes the bytes of replayed tool calls and misses the provider's
 * prompt cache on every turn.
 */
export const messages = pgTable(
  'messages',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    role: text('role').$type<'user' | 'assistant' | 'system'>().notNull(),
    parts: json('parts').$type<unknown[]>().notNull(),
    metadata: json('metadata').$type<Record<string, unknown> | null>(),
    createdAt,
  },
  (t) => [index('messages_thread_seq_idx').on(t.threadId, t.seq)],
);

export const runs = pgTable(
  'runs',
  {
    id: text('id').primaryKey(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    status: text('status').$type<'running' | 'completed' | 'stopped' | 'failed'>().notNull(),
    model: text('model').notNull(),
    chunkCount: integer('chunk_count').notNull().default(0),
    /** The whole recorded SSE log, copied out of Redis when the run ends, for replay. */
    chunks: json('chunks').$type<unknown[] | null>(),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('runs_thread_started_idx').on(t.threadId, t.startedAt)],
);

/** Content-addressed file bodies: identical content across versions and apps is stored once. */
export const blobs = pgTable('blobs', {
  hash: text('hash').primaryKey(),
  content: text('content').notNull(),
  bytes: integer('bytes').notNull(),
  createdAt,
});

/** The working tree of an app: what the preview serves right now. */
export const appFiles = pgTable(
  'app_files',
  {
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    path: text('path').notNull(),
    hash: text('hash')
      .notNull()
      .references(() => blobs.hash),
    bytes: integer('bytes').notNull(),
    updatedAt,
  },
  (t) => [primaryKey({ columns: [t.appId, t.path] })],
);

export const versions = pgTable(
  'versions',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    number: integer('number').notNull(),
    label: text('label').notNull(),
    kind: text('kind').$type<'initial' | 'ai' | 'visual' | 'manual' | 'restore'>().notNull(),
    /** path -> blob hash: a snapshot costs one row, however large the app is. */
    manifest: json('manifest').$type<Record<string, string>>().notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt,
  },
  (t) => [uniqueIndex('versions_app_number_idx').on(t.appId, t.number)],
);

export const roadmapItems = pgTable(
  'roadmap_items',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    status: text('status').$type<'planned' | 'in_progress' | 'done'>().notNull(),
    position: integer('position').notNull(),
    source: text('source').$type<'agent' | 'owner'>().notNull(),
    createdAt,
  },
  (t) => [index('roadmap_app_position_idx').on(t.appId, t.position)],
);
