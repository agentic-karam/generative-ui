import type { RoadmapItem } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { and, eq, max } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';
import { notFound } from '../lib/errors.ts';

type Draft = { title: string; description?: string; status: RoadmapItem['status'] };

export async function listRoadmap(appId: string): Promise<RoadmapItem[]> {
  const rows = await db
    .select()
    .from(schema.roadmapItems)
    .where(eq(schema.roadmapItems.appId, appId))
    .orderBy(schema.roadmapItems.position);
  return rows.map(({ id, title, description, status, position, source }) => ({
    id,
    title,
    description,
    status,
    position,
    source,
  }));
}

/** The agent owns its own items and replaces them wholesale; items the owner wrote are never touched. */
export async function replaceAgentRoadmap(appId: string, items: Draft[]): Promise<number> {
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.roadmapItems)
      .where(and(eq(schema.roadmapItems.appId, appId), eq(schema.roadmapItems.source, 'agent')));
    await tx.insert(schema.roadmapItems).values(
      items.map((item, i) => ({
        id: ulid(),
        appId,
        title: item.title,
        description: item.description ?? '',
        status: item.status,
        position: i,
        source: 'agent' as const,
      })),
    );
  });
  return items.length;
}

export async function addOwnerItem(appId: string, draft: Draft): Promise<RoadmapItem> {
  const [last] = await db
    .select({ value: max(schema.roadmapItems.position) })
    .from(schema.roadmapItems)
    .where(eq(schema.roadmapItems.appId, appId));
  const row = {
    id: ulid(),
    appId,
    title: draft.title,
    description: draft.description ?? '',
    status: draft.status,
    position: (last?.value ?? -1) + 1,
    source: 'owner' as const,
  };
  await db.insert(schema.roadmapItems).values(row);
  const { appId: _appId, ...item } = row;
  return item;
}

export async function updateItem(appId: string, itemId: string, patch: Partial<Draft>): Promise<void> {
  const rows = await db
    .update(schema.roadmapItems)
    .set(patch)
    .where(and(eq(schema.roadmapItems.id, itemId), eq(schema.roadmapItems.appId, appId)))
    .returning({ id: schema.roadmapItems.id });
  if (!rows.length) throw notFound('Roadmap item');
}

export async function removeItem(appId: string, itemId: string): Promise<void> {
  await db
    .delete(schema.roadmapItems)
    .where(and(eq(schema.roadmapItems.id, itemId), eq(schema.roadmapItems.appId, appId)));
}
