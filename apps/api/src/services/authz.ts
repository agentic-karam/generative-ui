import { and, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';
import { forbidden, notFound } from '../lib/errors.ts';

export type Role = 'owner' | 'editor' | 'viewer';
const RANK: Record<Role, number> = { viewer: 0, editor: 1, owner: 2 };

async function orgRole(orgId: string, userId: string): Promise<Role | null> {
  const [row] = await db
    .select({ role: schema.orgMembers.role })
    .from(schema.orgMembers)
    .where(and(eq(schema.orgMembers.orgId, orgId), eq(schema.orgMembers.userId, userId)));
  return row?.role ?? null;
}

/** Every read or write of an app goes through here. A stranger gets 404, not 403, so ids cannot be probed. */
export async function requireApp(appId: string, userId: string, min: Role = 'viewer') {
  const [app] = await db.select().from(schema.apps).where(eq(schema.apps.id, appId));
  if (!app) throw notFound('App');
  const role = await orgRole(app.orgId, userId);
  if (!role) throw notFound('App');
  if (RANK[role] < RANK[min]) throw forbidden();
  return { app, role };
}

export async function requireOrgBySlug(slug: string, userId: string, min: Role = 'viewer') {
  const [org] = await db.select().from(schema.orgs).where(eq(schema.orgs.slug, slug));
  if (!org) throw notFound('Workspace');
  const role = await orgRole(org.id, userId);
  if (!role) throw notFound('Workspace');
  if (RANK[role] < RANK[min]) throw forbidden();
  return { org, role };
}

export async function requireThread(threadId: string, userId: string, min: Role = 'viewer') {
  const [thread] = await db.select().from(schema.threads).where(eq(schema.threads.id, threadId));
  if (!thread) throw notFound('Thread');
  const { app, role } = await requireApp(thread.appId, userId, min);
  return { thread, app, role };
}
