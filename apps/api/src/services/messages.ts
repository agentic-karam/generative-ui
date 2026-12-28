import type { ZueslyUIMessage } from '@zuesly/contracts';
import { and, asc, eq, gte } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';
import { HttpError } from '../lib/errors.ts';

export async function loadMessages(threadId: string): Promise<ZueslyUIMessage[]> {
  const rows = await db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.threadId, threadId))
    .orderBy(asc(schema.messages.seq));
  return rows.map(
    (row) => ({ id: row.id, role: row.role, parts: row.parts, metadata: row.metadata ?? undefined }) as ZueslyUIMessage,
  );
}

/**
 * Insert, or replace in place when the id already exists. A continued
 * assistant message (after a tool answer or an approval) keeps its id and its
 * position in the thread, so it must overwrite rather than append.
 */
export async function upsertMessage(threadId: string, message: ZueslyUIMessage): Promise<void> {
  const values = {
    id: message.id,
    threadId,
    role: message.role,
    parts: message.parts as unknown[],
    metadata: message.metadata ?? null,
  };
  const written = await db
    .insert(schema.messages)
    .values(values)
    .onConflictDoUpdate({
      target: schema.messages.id,
      set: { parts: values.parts, metadata: values.metadata },
      setWhere: eq(schema.messages.threadId, threadId),
    })
    .returning({ id: schema.messages.id });
  // Ids come from the client, so an id that lives in another thread must not be overwritten.
  if (written.length === 0) throw new HttpError(400, 'invalid_message', 'That message belongs to another chat');
}

/** Drops a message and everything after it, which is what regenerating a reply means for the thread. */
export async function truncateFrom(threadId: string, messageId: string): Promise<void> {
  const [row] = await db
    .select({ seq: schema.messages.seq })
    .from(schema.messages)
    .where(and(eq(schema.messages.threadId, threadId), eq(schema.messages.id, messageId)));
  if (row)
    await db
      .delete(schema.messages)
      .where(and(eq(schema.messages.threadId, threadId), gte(schema.messages.seq, row.seq)));
}
