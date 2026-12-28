import { z } from 'zod';
import { filePathSchema, roadmapStatusSchema } from './tools.ts';

export const slugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,48}$/);

export const userSchema = z.object({ id: z.string(), email: z.string(), name: z.string() });
export type User = z.infer<typeof userSchema>;

export const orgSchema = z.object({ id: z.string(), slug: z.string(), name: z.string() });
export type Org = z.infer<typeof orgSchema>;

export const sessionSchema = z.object({ user: userSchema, orgs: z.array(orgSchema) });
export type Session = z.infer<typeof sessionSchema>;

export const loginRequestSchema = z.object({
  email: z.email().max(200),
  name: z.string().min(1).max(80),
});

export const appSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string(),
  headVersion: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type App = z.infer<typeof appSchema>;

export const createAppRequestSchema = z.object({
  prompt: z.string().min(1).max(4000),
  mode: z.enum(['build', 'plan']).default('build'),
});

export const threadSchema = z.object({
  id: z.string(),
  appId: z.string(),
  title: z.string(),
  activeRunId: z.string().nullable(),
  updatedAt: z.string(),
});
export type Thread = z.infer<typeof threadSchema>;

export const fileEntrySchema = z.object({ path: z.string(), bytes: z.number(), hash: z.string() });
export type FileEntry = z.infer<typeof fileEntrySchema>;

export const fileContentSchema = fileEntrySchema.extend({ content: z.string() });
export type FileContent = z.infer<typeof fileContentSchema>;

export const saveFileRequestSchema = z.object({ path: filePathSchema, content: z.string().max(200_000) });

export const versionKindSchema = z.enum(['initial', 'ai', 'visual', 'manual', 'restore']);
export const versionSchema = z.object({
  id: z.string(),
  number: z.number(),
  label: z.string(),
  kind: versionKindSchema,
  fileCount: z.number(),
  createdAt: z.string(),
  createdBy: z.string(),
});
export type Version = z.infer<typeof versionSchema>;

export const roadmapItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string(),
  status: roadmapStatusSchema,
  position: z.number(),
  source: z.enum(['agent', 'owner']),
});
export type RoadmapItem = z.infer<typeof roadmapItemSchema>;

export const roadmapUpsertSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(400).default(''),
  status: roadmapStatusSchema.default('planned'),
});

export const accessRoleSchema = z.enum(['owner', 'editor', 'viewer']);
export const accessEntrySchema = z.object({
  id: z.string(),
  email: z.string(),
  role: accessRoleSchema,
  status: z.enum(['active', 'invited']),
  createdAt: z.string(),
});
export type AccessEntry = z.infer<typeof accessEntrySchema>;
export const inviteRequestSchema = z.object({ email: z.email().max(200), role: accessRoleSchema.exclude(['owner']) });

/** One style or text change the visual editor made to the element at `nodePath`. */
export const visualEditSchema = z.object({
  file: filePathSchema,
  /** Child indexes from `<body>` down to the element. */
  nodePath: z.array(z.number().int().min(0)).max(64),
  styles: z.record(z.string().regex(/^[a-z-]+$/), z.string().max(200)).default({}),
  text: z.string().max(2000).optional(),
});
export type VisualEdit = z.infer<typeof visualEditSchema>;
export const visualEditRequestSchema = z.object({ edits: z.array(visualEditSchema).min(1).max(100) });

export const runSchema = z.object({
  id: z.string(),
  threadId: z.string(),
  status: z.enum(['running', 'completed', 'stopped', 'failed']),
  model: z.string(),
  chunkCount: z.number(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  error: z.string().nullable(),
});
export type Run = z.infer<typeof runSchema>;

/** One recorded SSE frame of a run: the raw chunk and when the server emitted it. */
export const recordedChunkSchema = z.object({ seq: z.number(), at: z.number(), chunk: z.unknown() });
export type RecordedChunk = z.infer<typeof recordedChunkSchema>;

export const chatRequestSchema = z.object({
  id: z.string(),
  trigger: z.enum(['submit-message', 'regenerate-message']).default('submit-message'),
  /** The new user message, or the assistant message being continued after a tool answer. */
  message: z.unknown().optional(),
  /** With `regenerate-message`: the assistant message to throw away and redo. */
  messageId: z.string().optional(),
  mode: z.enum(['build', 'plan']).default('build'),
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export const apiErrorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type ApiError = z.infer<typeof apiErrorSchema>;
