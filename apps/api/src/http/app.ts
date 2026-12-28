import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { config } from '../config.ts';
import { sql } from '../db/client.ts';
import { HttpError } from '../lib/errors.ts';
import { logger } from '../lib/logger.ts';
import { redis } from '../lib/redis.ts';
import { appRoutes } from '../routes/apps.ts';
import { authRoutes } from '../routes/auth.ts';
import { chatRoutes } from '../routes/chat.ts';
import { previewRoutes } from '../routes/preview.ts';

export function createApp() {
  const app = new Hono();

  app.use('/api/*', cors({ origin: config.WEB_ORIGIN, credentials: true }));

  app.get('/healthz', (c) => c.json({ ok: true }));
  app.get('/readyz', async (c) => {
    await Promise.all([sql`select 1`, redis.ping()]);
    return c.json({ ok: true });
  });

  app.route('/api/auth', authRoutes);
  app.route('/api', appRoutes);
  app.route('/api', chatRoutes);
  app.route('/preview', previewRoutes);

  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json({ error: { code: error.code, message: error.message } }, error.status);
    }
    logger.error({ err: error, path: c.req.path }, 'unhandled error');
    return c.json({ error: { code: 'internal', message: 'Something went wrong on our side' } }, 500);
  });

  return app;
}
