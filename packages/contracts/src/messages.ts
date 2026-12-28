import type { UIMessage, UIMessageChunk } from 'ai';
import { z } from 'zod';
import type { ZueslyUITools } from './tools.ts';

/** Message-level facts: one object per assistant message, merged as the stream sends more. */
export const messageMetadataSchema = z.object({
  runId: z.string().optional(),
  model: z.string().optional(),
  startedAt: z.number().optional(),
  firstTokenAt: z.number().optional(),
  finishedAt: z.number().optional(),
  finishReason: z.string().optional(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  steps: z.number().optional(),
});
export type MessageMetadata = z.infer<typeof messageMetadataSchema>;

export const agentPhaseSchema = z.enum(['queued', 'thinking', 'streaming', 'tooling', 'saving', 'done']);
export type AgentPhase = z.infer<typeof agentPhaseSchema>;

/**
 * Custom data parts, keyed without the `data-` prefix the wire adds.
 * `agent-phase` and `preview-refresh` are sent transient: they reach `onData`
 * and never enter `message.parts`. The others persist with the message.
 */
export const dataPartSchemas = {
  'agent-phase': z.object({ phase: agentPhaseSchema, label: z.string().optional() }),
  'preview-refresh': z.object({ reason: z.string() }),
  'file-change': z.object({
    path: z.string(),
    op: z.enum(['create', 'update', 'delete']),
    bytes: z.number(),
  }),
  version: z.object({
    versionId: z.string(),
    number: z.number(),
    label: z.string(),
    fileCount: z.number(),
  }),
};

export type ZueslyDataParts = {
  [K in keyof typeof dataPartSchemas]: z.infer<(typeof dataPartSchemas)[K]>;
};

export type ZueslyUIMessage = UIMessage<MessageMetadata, ZueslyDataParts, ZueslyUITools>;
export type ZueslyUIMessageChunk = UIMessageChunk<MessageMetadata, ZueslyDataParts>;
export type ZueslyMessagePart = ZueslyUIMessage['parts'][number];
