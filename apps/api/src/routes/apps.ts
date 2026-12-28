import {
  createAppRequestSchema,
  inviteRequestSchema,
  roadmapUpsertSchema,
  saveFileRequestSchema,
  visualEditRequestSchema,
} from '@zuesly/contracts';
import { Hono } from 'hono';
import { body, type Env, requireUser } from '../http/context.ts';
import { HttpError, notFound } from '../lib/errors.ts';
import { loadSession } from '../services/accounts.ts';
import * as apps from '../services/apps.ts';
import { requireApp, requireOrgBySlug } from '../services/authz.ts';
import * as files from '../services/files.ts';
import { mintPreviewToken } from '../services/preview.ts';
import { enforceRateLimit } from '../services/rate-limit.ts';
import * as roadmap from '../services/roadmap.ts';
import { createThread, listThreads } from '../services/threads.ts';
import { applyVisualEdits } from '../services/visual-edit.ts';

export const appRoutes = new Hono<Env>().use(requireUser);

appRoutes.get('/orgs/:orgSlug/apps', async (c) => {
  const { org } = await requireOrgBySlug(c.req.param('orgSlug'), c.get('userId'));
  return c.json({ apps: await apps.listApps(org.id) });
});

appRoutes.post('/orgs/:orgSlug/apps', async (c) => {
  const userId = c.get('userId');
  const { org } = await requireOrgBySlug(c.req.param('orgSlug'), userId, 'editor');
  const { prompt } = await body(c, createAppRequestSchema);
  await enforceRateLimit('create-app', userId, 20, 3600);
  const session = await loadSession(userId);
  return c.json(await apps.createApp(org.id, session!.user, prompt), 201);
});

/** Everything the app shell needs in one round trip: the app, its threads and a preview token. */
appRoutes.get('/orgs/:orgSlug/apps/:appSlug', async (c) => {
  const { org, role } = await requireOrgBySlug(c.req.param('orgSlug'), c.get('userId'));
  const app = await apps.findAppBySlug(org.id, c.req.param('appSlug'));
  return c.json({
    app: apps.toApp(app),
    role,
    threads: await listThreads(app.id),
    previewToken: mintPreviewToken({ appId: app.id, version: null }),
  });
});

appRoutes.post('/apps/:appId/threads', async (c) => {
  const userId = c.get('userId');
  const { app } = await requireApp(c.req.param('appId'), userId, 'editor');
  return c.json(await createThread(app.id, userId), 201);
});

appRoutes.get('/apps/:appId/files', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  return c.json({ files: await files.listFiles(app.id) });
});

appRoutes.get('/apps/:appId/files/content', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  const file = await files.readFile(app.id, c.req.query('path') ?? '');
  if (!file) throw notFound('File');
  return c.json(file);
});

appRoutes.put('/apps/:appId/files/content', async (c) => {
  const userId = c.get('userId');
  const { app } = await requireApp(c.req.param('appId'), userId, 'editor');
  const { path, content } = await body(c, saveFileRequestSchema);
  const result = await files.writeFile(app.id, path, content);
  const version = result.changed ? await files.snapshotVersion(app.id, userId, 'manual', `Edited ${path}`) : null;
  return c.json({ version });
});

appRoutes.get('/apps/:appId/versions', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  return c.json({ versions: await files.listVersions(app.id) });
});

appRoutes.post('/apps/:appId/versions/:versionId/restore', async (c) => {
  const userId = c.get('userId');
  const { app } = await requireApp(c.req.param('appId'), userId, 'editor');
  return c.json({ version: await files.restoreVersion(app.id, c.req.param('versionId'), userId) });
});

appRoutes.get('/apps/:appId/versions/:number/preview-token', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  return c.json({ previewToken: mintPreviewToken({ appId: app.id, version: Number(c.req.param('number')) }) });
});

appRoutes.post('/apps/:appId/visual-edits', async (c) => {
  const userId = c.get('userId');
  const { app } = await requireApp(c.req.param('appId'), userId, 'editor');
  const { edits } = await body(c, visualEditRequestSchema);

  let applied = 0;
  for (const path of new Set(edits.map((e) => e.file))) {
    const file = await files.readFile(app.id, path);
    if (!file) continue;
    const result = applyVisualEdits(
      file.content,
      edits.filter((e) => e.file === path),
    );
    applied += result.applied;
    if (result.applied > 0) await files.writeFile(app.id, path, result.html);
  }
  if (applied === 0)
    throw new HttpError(
      422,
      'nothing_applied',
      'Those elements are created by the app at runtime and cannot be edited visually',
    );
  const version = await files.snapshotVersion(app.id, userId, 'visual', 'Visual edits');
  return c.json({ version, applied, skipped: edits.length - applied });
});

appRoutes.get('/apps/:appId/roadmap', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  return c.json({ items: await roadmap.listRoadmap(app.id) });
});

appRoutes.post('/apps/:appId/roadmap', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'), 'editor');
  return c.json(await roadmap.addOwnerItem(app.id, await body(c, roadmapUpsertSchema)), 201);
});

appRoutes.patch('/apps/:appId/roadmap/:itemId', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'), 'editor');
  await roadmap.updateItem(app.id, c.req.param('itemId'), await body(c, roadmapUpsertSchema.partial()));
  return c.json({ ok: true });
});

appRoutes.delete('/apps/:appId/roadmap/:itemId', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'), 'editor');
  await roadmap.removeItem(app.id, c.req.param('itemId'));
  return c.json({ ok: true });
});

appRoutes.get('/apps/:appId/access', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'));
  return c.json({ entries: await apps.listAccess(app.id) });
});

appRoutes.post('/apps/:appId/access', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'), 'owner');
  const { email, role } = await body(c, inviteRequestSchema);
  return c.json(await apps.invite(app.id, email, role), 201);
});

appRoutes.delete('/apps/:appId/access/:accessId', async (c) => {
  const { app } = await requireApp(c.req.param('appId'), c.get('userId'), 'owner');
  await apps.revokeAccess(app.id, c.req.param('accessId'));
  return c.json({ ok: true });
});
