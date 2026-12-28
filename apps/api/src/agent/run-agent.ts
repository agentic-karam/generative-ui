import type { MessageMetadata, ZueslyUIMessage } from '@zuesly/contracts';
import { ulid } from '@zuesly/contracts';
import { convertToModelMessages, createUIMessageStream, isStepCount, streamText, toUIMessageStream } from 'ai';
import { logger } from '../lib/logger.ts';
import * as files from '../services/files.ts';
import { buildInstructions } from './instructions.ts';
import { resolveModel } from './model.ts';
import { createTools, type FileChange } from './tools.ts';

const MAX_STEPS = 8;

export type AgentRunInput = {
  runId: string;
  appId: string;
  appName: string;
  userId: string;
  mode: 'build' | 'plan';
  /** The whole thread, ending in the message that triggered this run. */
  history: ZueslyUIMessage[];
  signal: AbortSignal;
  onEnd: (result: { responseMessage: ZueslyUIMessage; status: 'completed' | 'stopped' | 'failed' }) => Promise<void>;
};

const TEXT_CHUNKS = new Set(['text-delta', 'reasoning-delta', 'tool-input-start']);

/**
 * Runs one agent turn and returns it as a UI message stream.
 *
 * The outer `createUIMessageStream` owns the message: it writes `start` and
 * `finish` itself and forwards the model's chunks between them. That is what
 * lets Zuesly add its own parts (phase, file changes, the new version) to the
 * same assistant message the model is writing.
 */
export function runAgent(input: AgentRunInput): ReadableStream {
  const last = input.history.at(-1);
  const continues = last?.role === 'assistant';
  const { model, label } = resolveModel();
  const changes = new Map<string, FileChange>();
  let modelFailed = false;
  const errorText = (error: unknown) => {
    logger.error({ err: error, runId: input.runId }, 'agent run failed');
    return error instanceof Error && error.message.startsWith('The mock model')
      ? error.message
      : 'The agent hit an error. Try again.';
  };

  return createUIMessageStream<ZueslyUIMessage>({
    originalMessages: input.history,
    onError: errorText,

    execute: async ({ writer }) => {
      const metadata = (patch: MessageMetadata) => writer.write({ type: 'message-metadata', messageMetadata: patch });
      const phase = (value: 'thinking' | 'streaming' | 'tooling' | 'saving' | 'done') =>
        writer.write({ type: 'data-agent-phase', data: { phase: value }, transient: true });

      writer.write({
        type: 'start',
        messageId: continues ? last.id : ulid(),
        messageMetadata: { runId: input.runId, model: label, startedAt: Date.now() },
      });
      phase('thinking');

      const tools = createTools({
        appId: input.appId,
        mode: input.mode,
        onFileChange: (change) => {
          changes.set(change.path, change);
          writer.write({ type: 'data-file-change', id: `file:${change.path}`, data: change });
          writer.write({ type: 'data-preview-refresh', data: { reason: change.path }, transient: true });
        },
      });

      const existing = await files.listFiles(input.appId);
      const result = streamText({
        model,
        instructions: buildInstructions({
          appName: input.appName,
          mode: input.mode,
          files: existing.map((f) => f.path),
        }),
        messages: await convertToModelMessages(input.history, { tools }),
        tools,
        toolApproval: { deleteFile: 'user-approval' },
        stopWhen: isStepCount(MAX_STEPS),
        abortSignal: input.signal,
        onToolExecutionStart: () => phase('tooling'),
      });

      let sawFirstToken = false;
      let steps = 0;
      const modelChunks = toUIMessageStream({
        stream: result.stream,
        originalMessages: input.history,
        sendStart: false,
        sendFinish: false,
        sendReasoning: true,
        onError: errorText,
      });
      for await (const chunk of modelChunks) {
        if (!sawFirstToken && TEXT_CHUNKS.has(chunk.type)) {
          sawFirstToken = true;
          metadata({ firstTokenAt: Date.now() });
          phase('streaming');
        }
        if (chunk.type === 'start-step') steps += 1;
        if (chunk.type === 'error') modelFailed = true;
        writer.write(chunk);
      }

      if (changes.size > 0 && !input.signal.aborted) {
        phase('saving');
        const version = await files.snapshotVersion(input.appId, input.userId, 'ai', summarize([...changes.values()]));
        writer.write({
          type: 'data-version',
          id: `version:${version.id}`,
          data: { versionId: version.id, number: version.number, label: version.label, fileCount: version.fileCount },
        });
      }

      const usage = await Promise.resolve(result.usage).catch(() => undefined);
      const finishReason = await Promise.resolve(result.finishReason).catch(() => undefined);
      phase('done');
      writer.write({
        type: 'finish',
        finishReason,
        messageMetadata: {
          finishedAt: Date.now(),
          finishReason,
          steps,
          inputTokens: usage?.inputTokens,
          outputTokens: usage?.outputTokens,
          totalTokens: usage?.totalTokens,
        },
      });
    },

    onEnd: async ({ responseMessage, outcome, isAborted }) => {
      const status =
        isAborted || input.signal.aborted
          ? 'stopped'
          : modelFailed || outcome.status === 'failed'
            ? 'failed'
            : 'completed';
      await input.onEnd({ responseMessage, status });
    },
  });
}

function summarize(changes: FileChange[]): string {
  if (changes.length === 1) {
    const [only] = changes;
    return `${only!.op === 'create' ? 'Added' : only!.op === 'delete' ? 'Removed' : 'Updated'} ${only!.path}`;
  }
  return `Changed ${changes.length} files`;
}
