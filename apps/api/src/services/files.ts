import { createHash } from 'node:crypto';
import type { FileContent, FileEntry, Version } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db, schema } from '../db/client.ts';
import { notFound } from '../lib/errors.ts';

type VersionKind = Version['kind'];

export function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

async function putBlob(content: string): Promise<{ hash: string; bytes: number }> {
  const hash = hashContent(content);
  const bytes = Buffer.byteLength(content);
  await db.insert(schema.blobs).values({ hash, content, bytes }).onConflictDoNothing();
  return { hash, bytes };
}

export async function listFiles(appId: string): Promise<FileEntry[]> {
  return db
    .select({ path: schema.appFiles.path, bytes: schema.appFiles.bytes, hash: schema.appFiles.hash })
    .from(schema.appFiles)
    .where(eq(schema.appFiles.appId, appId))
    .orderBy(schema.appFiles.path);
}

export async function readFile(appId: string, path: string): Promise<FileContent | null> {
  const [row] = await db
    .select({
      path: schema.appFiles.path,
      bytes: schema.appFiles.bytes,
      hash: schema.appFiles.hash,
      content: schema.blobs.content,
    })
    .from(schema.appFiles)
    .innerJoin(schema.blobs, eq(schema.blobs.hash, schema.appFiles.hash))
    .where(and(eq(schema.appFiles.appId, appId), eq(schema.appFiles.path, path)));
  return row ?? null;
}

export async function writeFile(appId: string, path: string, content: string) {
  const { hash, bytes } = await putBlob(content);
  const [existing] = await db
    .select({ hash: schema.appFiles.hash })
    .from(schema.appFiles)
    .where(and(eq(schema.appFiles.appId, appId), eq(schema.appFiles.path, path)));
  await db
    .insert(schema.appFiles)
    .values({ appId, path, hash, bytes })
    .onConflictDoUpdate({
      target: [schema.appFiles.appId, schema.appFiles.path],
      set: { hash, bytes, updatedAt: new Date() },
    });
  return { path, bytes, created: !existing, changed: existing?.hash !== hash };
}

export async function deleteFile(appId: string, path: string): Promise<boolean> {
  const rows = await db
    .delete(schema.appFiles)
    .where(and(eq(schema.appFiles.appId, appId), eq(schema.appFiles.path, path)))
    .returning({ path: schema.appFiles.path });
  return rows.length > 0;
}

/**
 * Snapshots the working tree as the next version. The number comes from a row
 * lock on the app, so two writers finishing at once get consecutive numbers
 * instead of a unique-index failure.
 */
export async function snapshotVersion(
  appId: string,
  userId: string,
  kind: VersionKind,
  label: string,
): Promise<Version> {
  return db.transaction(async (tx) => {
    const [app] = await tx
      .select({ headVersion: schema.apps.headVersion })
      .from(schema.apps)
      .where(eq(schema.apps.id, appId))
      .for('update');
    if (!app) throw notFound('App');

    const files = await tx
      .select({ path: schema.appFiles.path, hash: schema.appFiles.hash })
      .from(schema.appFiles)
      .where(eq(schema.appFiles.appId, appId));
    const manifest = Object.fromEntries(files.map((f) => [f.path, f.hash]));
    const number = app.headVersion + 1;
    const row = { id: ulid(), appId, number, label, kind, manifest, createdBy: userId };

    const [inserted] = await tx.insert(schema.versions).values(row).returning();
    await tx.update(schema.apps).set({ headVersion: number, updatedAt: new Date() }).where(eq(schema.apps.id, appId));
    return toVersion(inserted!, userId);
  });
}

function toVersion(row: typeof schema.versions.$inferSelect, createdBy: string): Version {
  return {
    id: row.id,
    number: row.number,
    label: row.label,
    kind: row.kind,
    fileCount: Object.keys(row.manifest).length,
    createdAt: row.createdAt.toISOString(),
    createdBy,
  };
}

export async function listVersions(appId: string): Promise<Version[]> {
  const rows = await db
    .select({ version: schema.versions, author: schema.users.name })
    .from(schema.versions)
    .innerJoin(schema.users, eq(schema.users.id, schema.versions.createdBy))
    .where(eq(schema.versions.appId, appId))
    .orderBy(desc(schema.versions.number))
    .limit(200);
  return rows.map((r) => toVersion(r.version, r.author));
}

/** Makes the working tree equal a past version, then records that as a new version: history only grows. */
export async function restoreVersion(appId: string, versionId: string, userId: string): Promise<Version> {
  const [target] = await db
    .select()
    .from(schema.versions)
    .where(and(eq(schema.versions.id, versionId), eq(schema.versions.appId, appId)));
  if (!target) throw notFound('Version');

  const hashes = Object.values(target.manifest);
  const sizes = hashes.length
    ? await db
        .select({ hash: schema.blobs.hash, bytes: schema.blobs.bytes })
        .from(schema.blobs)
        .where(inArray(schema.blobs.hash, hashes))
    : [];
  const bytesByHash = new Map(sizes.map((s) => [s.hash, s.bytes]));

  await db.transaction(async (tx) => {
    await tx.delete(schema.appFiles).where(eq(schema.appFiles.appId, appId));
    const rows = Object.entries(target.manifest).map(([path, hash]) => ({
      appId,
      path,
      hash,
      bytes: bytesByHash.get(hash) ?? 0,
    }));
    if (rows.length) await tx.insert(schema.appFiles).values(rows);
  });
  return snapshotVersion(appId, userId, 'restore', `Restored v${target.number}`);
}

export async function readVersionFile(appId: string, versionNumber: number, path: string): Promise<string | null> {
  const [row] = await db
    .select({ hash: sql<string | null>`${schema.versions.manifest} ->> ${path}` })
    .from(schema.versions)
    .where(and(eq(schema.versions.appId, appId), eq(schema.versions.number, versionNumber)));
  if (!row?.hash) return null;
  const [blob] = await db
    .select({ content: schema.blobs.content })
    .from(schema.blobs)
    .where(eq(schema.blobs.hash, row.hash));
  return blob?.content ?? null;
}
