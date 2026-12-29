import { waitUntil } from '@vercel/functions';
import {
  type ChatRequest,
  dataPartSchemas,
  messageMetadataSchema,
  ulid,
  type ZueslyUIMessage,
} from '@zuesly/contracts';
import { validateUIMessages } from 'ai';
import { and, eq } from 'drizzle-orm';
import { resolveModel } from '../agent/model.ts';
import { runAgent } from '../agent/run-agent.ts';
import { createTools } from '../agent/tools.ts';
import { db, schema } from '../db/client.ts';
import { conflict, HttpError } from '../lib/errors.ts';
import { logger } from '../lib/logger.ts';
import { loadMessages, truncateFrom, upsertMessage } from './messages.ts';
import { acquireThreadLock, refreshThreadLock, releaseThreadLock, threadLockHolder } from './run-lock.ts';
import { appendChunk, endRunLog, onCancel, readRecordedChunks, requestCancel } from './run-log.ts';

const LOCK_REFRESH_MS = 60_000;
const liveRuns = new Set<{ abort: AbortController; finished: Promise<void> }>();

type ThreadRow = typeof schema.threads.$inferSelect;
type AppRow = typeof schema.apps.$inferSelect;

export type StartRunInput = {
  thread: ThreadRow;
  app: AppRow;
  userId: string;
  request: ChatRequest;
};

/** The shapes stored messages must still satisfy; `execute` is irrelevant to validation. */
const validationTools = createTools({ appId: '', mode: 'plan', onFileChange: () => {} });

/**
 * The thread as the model should see it for this request. A new message is
 * appended; a message whose id is already stored (an assistant message coming
 * back with a tool answer or an approval) replaces the stored copy; a
 * regenerate cuts the thread back to just before the reply being redone.
 */
async function buildHistory(threadId: string, request: ChatRequest): Promise<ZueslyUIMessage[]> {
  const stored = await loadMessages(threadId);
  let merged: unknown[];
  let dropFrom: string | undefined;

  if (request.trigger === 'regenerate-message') {
    const at = request.messageId
      ? stored.findIndex((m) => m.id === request.messageId)
      : stored.findLastIndex((m) => m.role === 'assistant');
    if (at <= 0) throw new HttpError(400, 'invalid_message', 'There is no reply to regenerate');
    dropFrom = stored[at]!.id;
    merged = stored.slice(0, at);
  } else {
    const at = stored.findIndex((m) => m.id === (request.message as { id?: string } | undefined)?.id);
    dropFrom = at === -1 ? undefined : stored[at + 1]?.id;
    merged = at === -1 ? [...closeOpenToolCalls(stored), request.message] : [...stored.slice(0, at), request.message];
  }

  try {
    const history = await validateUIMessages<ZueslyUIMessage>({
      messages: merged,
      tools: validationTools,
      dataSchemas: dataPartSchemas,
      metadataSchema: messageMetadataSchema.optional(),
    });
    // Rows go only once the request is known to be readable, so a refused one leaves the thread whole.
    if (dropFrom) await truncateFrom(threadId, dropFrom);
    return history;
  } catch (error) {
    logger.warn({ err: error, threadId }, 'rejected an invalid chat message');
    throw new HttpError(400, 'invalid_message', 'That message could not be read');
  }
}

const OPEN_TOOL_STATES = new Set(['input-streaming', 'input-available', 'approval-requested']);

/**
 * Trap: a tool call with no result makes the next model call throw, and the
 * thread stays broken. An owner who types past an unanswered question or
 * approval has moved on, so the call is closed as an error the model can read.
 */
function closeOpenToolCalls(stored: ZueslyUIMessage[]): ZueslyUIMessage[] {
  const last = stored.at(-1);
  if (last?.role !== 'assistant') return stored;
  const parts = last.parts.map((part) => {
    const state = (part as { state?: string }).state;
    if (!part.type.startsWith('tool-') || !state || !OPEN_TOOL_STATES.has(state)) return part;
    const { approval: _approval, ...rest } = part as Record<string, unknown>;
    return {
      ...rest,
      input: rest.input ?? {},
      state: 'output-error',
      errorText: 'The owner moved on without answering.',
    };
  });
  return [...stored.slice(0, -1), { ...last, parts } as ZueslyUIMessage];
}

/**
 * Starts a run and returns its id. Generation is detached from the request:
 * the caller tails the run log, exactly as a client reconnecting later would.
 */
export async function startRun(input: StartRunInput): Promise<string> {
  const { thread } = input;
  const runId = ulid();
  if (!(await acquireThreadLock(thread.id, runId))) {
    throw conflict('run_in_progress', 'The agent is still working on this chat');
  }

  try {
    const history = await buildHistory(thread.id, input.request);
    const trigger = history.at(-1)!;
    const before = history.at(-2);
    if (trigger.role === 'user' && before?.role === 'assistant') await upsertMessage(thread.id, before);
    await upsertMessage(thread.id, trigger);

    await db
      .insert(schema.runs)
      .values({ id: runId, threadId: thread.id, status: 'running', model: resolveModel().label });
    await db
      .update(schema.threads)
      .set({ activeRunId: runId, updatedAt: new Date(), ...titleFromFirstMessage(thread, history) })
      .where(eq(schema.threads.id, thread.id));

    // On a serverless host the invocation would end with the response; this keeps it alive until
    // the run is recorded. On a long-running server there is no such context and it does nothing.
    waitUntil(
      produce({ ...input, runId, history }).catch((error) => {
        logger.error({ err: error, runId }, 'run could not be closed out');
      }),
    );
    return runId;
  } catch (error) {
    await releaseThreadLock(thread.id, runId);
    throw error;
  }
}

function titleFromFirstMessage(thread: ThreadRow, history: ZueslyUIMessage[]) {
  if (thread.title !== 'New chat' || history.length !== 1) return {};
  const text = history[0]!.parts
    .map((p) => (p.type === 'text' ? p.text : ''))
    .join(' ')
    .trim();
  return text ? { title: text.slice(0, 60) } : {};
}

async function produce(input: StartRunInput & { runId: string; history: ZueslyUIMessage[] }): Promise<void> {
  const { runId, thread } = input;
  const abort = new AbortController();
  const stopListening = onCancel(runId, () => abort.abort());
  // A run can outlive the lock's TTL; without this a second run could start on the thread mid-reply.
  const keepLock = setInterval(() => void refreshThreadLock(thread.id, runId).catch(() => {}), LOCK_REFRESH_MS);
  let done!: () => void;
  const finished = new Promise<void>((resolve) => {
    done = resolve;
  });
  const live = { abort, finished };
  liveRuns.add(live);
  let status: 'completed' | 'stopped' | 'failed' = 'failed';
  let failure: string | null = null;

  try {
    const stream = runAgent({
      runId,
      appId: input.app.id,
      appName: input.app.name,
      userId: input.userId,
      mode: input.request.mode,
      history: input.history,
      signal: abort.signal,
      onEnd: async (result) => {
        status = result.status;
        if (result.responseMessage.parts.length > 0) await upsertMessage(thread.id, result.responseMessage);
      },
    });
    for await (const chunk of stream) await appendChunk(runId, chunk);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
    logger.error({ err: error, runId }, 'run producer crashed');
    await appendChunk(runId, { type: 'error', errorText: 'The agent hit an error. Try again.' }).catch(() => {});
  } finally {
    stopListening();
    clearInterval(keepLock);
    try {
      await finalize(thread.id, runId, failure ? 'failed' : status, failure);
    } finally {
      liveRuns.delete(live);
      done();
    }
  }
}

/** Stops every run this process is producing and waits for each to be recorded. Called on shutdown. */
export async function drainRuns(): Promise<void> {
  const runs = [...liveRuns];
  for (const run of runs) run.abort.abort();
  await Promise.allSettled(runs.map((run) => run.finished));
}

async function finalize(
  threadId: string,
  runId: string,
  status: 'completed' | 'stopped' | 'failed',
  error: string | null,
) {
  // The database is settled before the log ends, so a client that saw the end can read or send at once.
  try {
    const chunks = await readRecordedChunks(runId).catch(() => []);
    await db
      .update(schema.runs)
      .set({ status, error, chunks, chunkCount: chunks.length, finishedAt: new Date() })
      .where(eq(schema.runs.id, runId));
    await db
      .update(schema.threads)
      .set({ activeRunId: null, updatedAt: new Date() })
      .where(and(eq(schema.threads.id, threadId), eq(schema.threads.activeRunId, runId)));
  } finally {
    await releaseThreadLock(threadId, runId).catch(() => {});
    await endRunLog(runId).catch(() => {});
  }
}

/**
 * The run a client should reconnect to, or null. A thread can name a run that
 * no process is producing any more (its api replica died): the lock has
 * expired by then, so the run is closed out here instead of tailed forever.
 */
export async function resumableRun(thread: ThreadRow): Promise<string | null> {
  const runId = thread.activeRunId;
  if (!runId) return null;
  if ((await threadLockHolder(thread.id)) === runId) return runId;
  await finalize(thread.id, runId, 'failed', 'The run was interrupted');
  return null;
}

export async function stopRun(thread: ThreadRow): Promise<void> {
  if (thread.activeRunId) await requestCancel(thread.activeRunId);
}
