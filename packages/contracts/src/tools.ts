import { z } from 'zod';

/** App file paths are relative, forward-slashed, and can never climb out of the app. */
export const filePathSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_\-./]+$/, 'Use letters, digits, dot, dash, underscore and slash only')
  .refine((p) => !p.startsWith('/') && !p.split('/').includes('..'), 'Path must stay inside the app');

export const roadmapStatusSchema = z.enum(['planned', 'in_progress', 'done']);

/**
 * Input and output schemas of every agent tool. The api attaches `execute` to
 * these; the web renders tool parts from the same shapes, so neither side can
 * drift from the other.
 */
export const toolSchemas = {
  writeFile: {
    input: z.object({ path: filePathSchema, content: z.string().max(200_000) }),
    output: z.object({ path: z.string(), bytes: z.number(), created: z.boolean() }),
  },
  readFile: {
    input: z.object({ path: filePathSchema }),
    output: z.object({ path: z.string(), content: z.string() }),
  },
  listFiles: {
    input: z.object({}),
    output: z.object({ files: z.array(z.object({ path: z.string(), bytes: z.number() })) }),
  },
  deleteFile: {
    input: z.object({ path: filePathSchema }),
    output: z.object({ path: z.string(), deleted: z.boolean() }),
  },
  updateRoadmap: {
    input: z.object({
      items: z
        .array(
          z.object({
            title: z.string().min(1).max(120),
            description: z.string().max(400).optional(),
            status: roadmapStatusSchema,
          }),
        )
        .min(1)
        .max(12),
    }),
    output: z.object({ count: z.number() }),
  },
  /** Has no server `execute`: the browser answers it, which pauses the agent loop on the owner. */
  askChoice: {
    input: z.object({
      question: z.string().min(1).max(300),
      options: z.array(z.string().min(1).max(80)).min(2).max(4),
    }),
    output: z.object({ answer: z.string() }),
  },
} as const;

export type ToolName = keyof typeof toolSchemas;
export const TOOL_NAMES = Object.keys(toolSchemas) as ToolName[];

/** The `UITools` shape `UIMessage` wants: `{ [tool]: { input, output } }`. */
export type ZueslyUITools = {
  [K in ToolName]: {
    input: z.infer<(typeof toolSchemas)[K]['input']>;
    output: z.infer<(typeof toolSchemas)[K]['output']>;
  };
};
