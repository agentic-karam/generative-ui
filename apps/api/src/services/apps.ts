import type { AccessEntry, App } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { and, desc, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';
import { conflict, notFound } from '../lib/errors.ts';
import { uniqueSlug } from './accounts.ts';
import { snapshotVersion } from './files.ts';
import { createThread } from './threads.ts';

type AppRow = typeof schema.apps.$inferSelect;

export function toApp(row: AppRow): App {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    headVersion: row.headVersion,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function nameFromPrompt(prompt: string): string {
  const words = prompt
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  return words.length ? words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ') : 'Untitled app';
}

/** Creates the app, its owner's access row, an empty first version and the first chat thread. */
export async function createApp(orgId: string, user: { id: string; email: string }, prompt: string) {
  const name = nameFromPrompt(prompt);
  const app = {
    id: ulid(),
    orgId,
    slug: uniqueSlug(name),
    name,
    description: prompt.slice(0, 280),
    createdBy: user.id,
  };
  await db.transaction(async (tx) => {
    await tx.insert(schema.apps).values(app);
    await tx
      .insert(schema.appAccess)
      .values({ id: ulid(), appId: app.id, email: user.email, role: 'owner', status: 'active' });
  });
  await snapshotVersion(app.id, user.id, 'initial', 'Blank app');
  const thread = await createThread(app.id, user.id);
  const [row] = await db.select().from(schema.apps).where(eq(schema.apps.id, app.id));
  return { app: toApp(row!), thread };
}

export async function listApps(orgId: string): Promise<App[]> {
  const rows = await db
    .select()
    .from(schema.apps)
    .where(eq(schema.apps.orgId, orgId))
    .orderBy(desc(schema.apps.updatedAt))
    .limit(100);
  return rows.map(toApp);
}

export async function findAppBySlug(orgId: string, slug: string): Promise<AppRow> {
  const [row] = await db
    .select()
    .from(schema.apps)
    .where(and(eq(schema.apps.orgId, orgId), eq(schema.apps.slug, slug)));
  if (!row) throw notFound('App');
  return row;
}

export async function listAccess(appId: string): Promise<AccessEntry[]> {
  const rows = await db
    .select()
    .from(schema.appAccess)
    .where(eq(schema.appAccess.appId, appId))
    .orderBy(schema.appAccess.createdAt);
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    role: r.role,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function invite(appId: string, email: string, role: 'editor' | 'viewer'): Promise<AccessEntry> {
  const row = { id: ulid(), appId, email: email.trim().toLowerCase(), role, status: 'invited' as const };
  const inserted = await db.insert(schema.appAccess).values(row).onConflictDoNothing().returning();
  if (!inserted.length) throw conflict('already_invited', `${row.email} already has access`);
  return { id: row.id, email: row.email, role, status: 'invited', createdAt: inserted[0]!.createdAt.toISOString() };
}

export async function revokeAccess(appId: string, accessId: string): Promise<void> {
  const [row] = await db
    .select()
    .from(schema.appAccess)
    .where(and(eq(schema.appAccess.id, accessId), eq(schema.appAccess.appId, appId)));
  if (!row) throw notFound('Access entry');
  if (row.role === 'owner') throw conflict('owner_required', 'An app must keep its owner');
  await db.delete(schema.appAccess).where(eq(schema.appAccess.id, accessId));
}
