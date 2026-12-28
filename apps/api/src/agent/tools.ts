import { toolSchemas } from '@zuesly/contracts';
import { tool } from 'ai';
import * as files from '../services/files.ts';
import { replaceAgentRoadmap } from '../services/roadmap.ts';

export type FileChange = { path: string; op: 'create' | 'update' | 'delete'; bytes: number };

export type ToolEnv = {
  appId: string;
  mode: 'build' | 'plan';
  onFileChange: (change: FileChange) => void;
};

/**
 * The agent's tools, bound to one app for one run. Schemas come from
 * contracts; only `execute` lives here. `askChoice` gets no `execute`: the
 * model's call is forwarded to the browser, and the loop stops until the
 * owner's answer comes back as a tool output on the next request.
 */
export function createTools(env: ToolEnv) {
  const refuseInPlanMode = () => {
    if (env.mode === 'plan') throw new Error('Plan mode is read-only. Ask the owner to switch to build mode.');
  };

  return {
    writeFile: tool({
      description: 'Create or replace one file of the app. Send the complete file content.',
      inputSchema: toolSchemas.writeFile.input,
      outputSchema: toolSchemas.writeFile.output,
      execute: async ({ path, content }) => {
        refuseInPlanMode();
        const result = await files.writeFile(env.appId, path, content);
        if (result.changed) env.onFileChange({ path, op: result.created ? 'create' : 'update', bytes: result.bytes });
        return { path, bytes: result.bytes, created: result.created };
      },
    }),
    readFile: tool({
      description: 'Read one file of the app.',
      inputSchema: toolSchemas.readFile.input,
      outputSchema: toolSchemas.readFile.output,
      execute: async ({ path }) => {
        const file = await files.readFile(env.appId, path);
        if (!file) throw new Error(`No file at ${path}`);
        return { path, content: file.content };
      },
    }),
    listFiles: tool({
      description: 'List every file of the app with its size.',
      inputSchema: toolSchemas.listFiles.input,
      outputSchema: toolSchemas.listFiles.output,
      execute: async () => ({
        files: (await files.listFiles(env.appId)).map(({ path, bytes }) => ({ path, bytes })),
      }),
    }),
    deleteFile: tool({
      description: 'Delete one file of the app. The owner is asked to approve first.',
      inputSchema: toolSchemas.deleteFile.input,
      outputSchema: toolSchemas.deleteFile.output,
      execute: async ({ path }) => {
        refuseInPlanMode();
        const deleted = await files.deleteFile(env.appId, path);
        if (deleted) env.onFileChange({ path, op: 'delete', bytes: 0 });
        return { path, deleted };
      },
    }),
    updateRoadmap: tool({
      description: 'Replace the agent-written roadmap of the app with these items.',
      inputSchema: toolSchemas.updateRoadmap.input,
      outputSchema: toolSchemas.updateRoadmap.output,
      execute: async ({ items }) => ({ count: await replaceAgentRoadmap(env.appId, items) }),
    }),
    askChoice: tool({
      description: 'Ask the owner to pick one option when the request is ambiguous.',
      inputSchema: toolSchemas.askChoice.input,
      outputSchema: toolSchemas.askChoice.output,
    }),
  };
}

export type ZueslyTools = ReturnType<typeof createTools>;
