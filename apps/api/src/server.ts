import { serve } from '@hono/node-server';
import { resolveModel } from './agent/model.ts';
import { config } from './config.ts';
import { sql } from './db/client.ts';
import { createApp } from './http/app.ts';
import { logger } from './lib/logger.ts';
import { redis } from './lib/redis.ts';
import { drainRuns } from './services/chat.ts';

// Resolved once here so a missing provider key stops the boot instead of the first chat.
resolveModel();

const server = serve({ fetch: createApp().fetch, port: config.PORT }, (info) => {
  logger.info({ port: info.port, model: config.ZUESLY_MODEL }, 'zuesly api listening');
});

/** Stop taking connections, stop and record the runs this process owns, then close the stores. */
async function shutdown(signal: string) {
  logger.info({ signal }, 'shutting down');
  void drainRuns();
  server.close(async () => {
    await drainRuns();
    await Promise.allSettled([sql.end({ timeout: 5 }), redis.quit()]);
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 25_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
