import type { Org, Session, User } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';

function slugify(text: string): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base.length >= 2 ? base : `org-${base}`;
}

export function uniqueSlug(text: string): string {
  return `${slugify(text)}-${ulid().slice(-6).toLowerCase()}`;
}

/** Signs a person in by email, creating the user and a personal org the first time. */
export async function findOrCreateUser(email: string, name: string): Promise<User> {
  const normalized = email.trim().toLowerCase();
  const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, normalized));
  if (existing) return existing;

  return db.transaction(async (tx) => {
    const user = { id: ulid(), email: normalized, name };
    await tx.insert(schema.users).values(user);
    const orgId = ulid();
    await tx.insert(schema.orgs).values({ id: orgId, slug: uniqueSlug(name), name: `${name}'s workspace` });
    await tx.insert(schema.orgMembers).values({ orgId, userId: user.id, role: 'owner' });
    return user;
  });
}

export async function loadSession(userId: string): Promise<Session | null> {
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
  if (!user) return null;
  const orgs: Org[] = await db
    .select({ id: schema.orgs.id, slug: schema.orgs.slug, name: schema.orgs.name })
    .from(schema.orgMembers)
    .innerJoin(schema.orgs, eq(schema.orgs.id, schema.orgMembers.orgId))
    .where(eq(schema.orgMembers.userId, userId));
  return { user: { id: user.id, email: user.email, name: user.name }, orgs };
}
