import { chatRequestSchema } from '@zuesly/contracts';
import { Hono } from 'hono';
import { body, type Env, requireUser } from '../http/context.ts';
import { runStreamResponse } from '../http/sse.ts';
import { notFound } from '../lib/errors.ts';
import { requireThread } from '../services/authz.ts';
import { resumableRun, startRun, stopRun } from '../services/chat.ts';
import { loadMessages } from '../services/messages.ts';
import { enforceRateLimit } from '../services/rate-limit.ts';
import { deleteThread, listRuns, readRunChunks, toThread } from '../services/threads.ts';

export const chatRoutes = new Hono<Env>().use(requireUser);

/** `useChat` posts here. The response is the tail of the run this request started. */
chatRoutes.post('/chat', async (c) => {
  const userId = c.get('userId');
  const request = await body(c, chatRequestSchema);
  const { thread, app } = await requireThread(request.id, userId, 'editor');
  await enforceRateLimit('chat', userId, 30, 60);
  const runId = await startRun({ thread, app, userId, request });
  return runStreamResponse(runId);
});

/** `useChat({ resume: true })` calls this on mount: 204 when idle, otherwise a replay of the live run. */
chatRoutes.get('/chat/:threadId/stream', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  const runId = await resumableRun(thread);
  return runId ? runStreamResponse(runId) : c.body(null, 204);
});

chatRoutes.post('/chat/:threadId/stop', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'), 'editor');
  await stopRun(thread);
  return c.json({ ok: true });
});

chatRoutes.get('/threads/:threadId', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  return c.json({ thread: toThread(thread), messages: await loadMessages(thread.id) });
});

chatRoutes.delete('/threads/:threadId', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'), 'editor');
  await deleteThread(thread.id);
  return c.json({ ok: true });
});

chatRoutes.get('/threads/:threadId/runs', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  return c.json({ runs: await listRuns(thread.id) });
});

chatRoutes.get('/threads/:threadId/runs/:runId/chunks', async (c) => {
  const { thread } = await requireThread(c.req.param('threadId'), c.get('userId'));
  const chunks = await readRunChunks(thread.id, c.req.param('runId'));
  if (!chunks) throw notFound('Run');
  return c.json({ chunks });
});
