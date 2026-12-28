import type { Run, Thread } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { and, desc, eq } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';

type ThreadRow = typeof schema.threads.$inferSelect;
type RunRow = Omit<typeof schema.runs.$inferSelect, 'chunks'>;

export function toThread(row: ThreadRow): Thread {
  return {
    id: row.id,
    appId: row.appId,
    title: row.title,
    activeRunId: row.activeRunId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toRun(row: RunRow): Run {
  return {
    id: row.id,
    threadId: row.threadId,
    status: row.status,
    model: row.model,
    chunkCount: row.chunkCount,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt?.toISOString() ?? null,
    error: row.error,
  };
}

export async function createThread(appId: string, userId: string, title = 'New chat'): Promise<Thread> {
  const [row] = await db.insert(schema.threads).values({ id: ulid(), appId, title, createdBy: userId }).returning();
  return toThread(row!);
}

export async function listThreads(appId: string): Promise<Thread[]> {
  const rows = await db
    .select()
    .from(schema.threads)
    .where(eq(schema.threads.appId, appId))
    .orderBy(desc(schema.threads.updatedAt))
    .limit(100);
  return rows.map(toThread);
}

export async function renameThread(threadId: string, title: string): Promise<void> {
  await db.update(schema.threads).set({ title }).where(eq(schema.threads.id, threadId));
}

export async function deleteThread(threadId: string): Promise<void> {
  await db.delete(schema.threads).where(eq(schema.threads.id, threadId));
}

const RUN_COLUMNS = {
  id: schema.runs.id,
  threadId: schema.runs.threadId,
  status: schema.runs.status,
  model: schema.runs.model,
  chunkCount: schema.runs.chunkCount,
  error: schema.runs.error,
  startedAt: schema.runs.startedAt,
  finishedAt: schema.runs.finishedAt,
};

export async function listRuns(threadId: string): Promise<Run[]> {
  const rows = await db
    .select(RUN_COLUMNS)
    .from(schema.runs)
    .where(eq(schema.runs.threadId, threadId))
    .orderBy(desc(schema.runs.startedAt))
    .limit(50);
  return rows.map(toRun);
}

export async function readRunChunks(threadId: string, runId: string): Promise<unknown[] | null> {
  const [row] = await db
    .select({ chunks: schema.runs.chunks })
    .from(schema.runs)
    .where(and(eq(schema.runs.id, runId), eq(schema.runs.threadId, threadId)));
  return row ? (row.chunks ?? []) : null;
}
