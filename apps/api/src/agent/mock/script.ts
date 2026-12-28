import type { LanguageModelV4Prompt } from '@ai-sdk/provider';
import { accentFrom, editHtml, recolour, renderApp, specFromPrompt } from './templates.ts';

export type ToolCallPlan = { toolName: string; input: unknown };
export type StepPlan = { reasoning?: string; text?: string; toolCalls?: ToolCallPlan[]; fail?: string };

type ToolResult = { toolName: string; output: unknown };

function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.map((part) => (part?.type === 'text' ? String(part.text) : '')).join('');
}

/** What the conversation looks like since the owner last spoke: their words, and what tools returned after. */
function readTurn(prompt: LanguageModelV4Prompt) {
  const lastUser = prompt.findLastIndex((m) => m.role === 'user');
  const request = lastUser === -1 ? '' : textOf(prompt[lastUser]!.content);
  const results: ToolResult[] = [];
  for (const message of prompt.slice(lastUser + 1)) {
    if (message.role !== 'tool') continue;
    for (const part of message.content) {
      if (part.type !== 'tool-result') continue;
      const output = part.output.type === 'json' || part.output.type === 'text' ? part.output.value : undefined;
      results.push({ toolName: part.toolName, output });
    }
  }
  const system = prompt.find((m) => m.role === 'system');
  const hasFiles = system ? !textOf(system.content).includes('(no files yet)') : false;
  const planMode = system ? textOf(system.content).includes('PLAN mode') : false;
  return { request, results, hasFiles, planMode };
}

function buildStep(request: string): StepPlan {
  const spec = specFromPrompt(request);
  const files = renderApp(spec);
  return {
    reasoning: `The owner wants "${request.slice(0, 80)}". A ${spec.kind} page fits: one HTML file, one stylesheet, one script.`,
    text: `I'll build ${spec.title} as a small ${spec.kind} app.`,
    toolCalls: [
      ...Object.entries(files).map(([path, content]) => ({ toolName: 'writeFile', input: { path, content } })),
      {
        toolName: 'updateRoadmap',
        input: {
          items: [
            { title: `Build the first version of ${spec.title}`, status: 'done' },
            {
              title: 'Save data between visits',
              description: 'Keep entries in the browser so a refresh does not lose them.',
              status: 'planned',
            },
            { title: 'Dark mode', status: 'planned' },
          ],
        },
      },
    ],
  };
}

/**
 * Decides the next model step from the prompt alone, the way a real model
 * would: no hidden state, so a resumed or replayed run plans the same step.
 */
export function planStep(prompt: LanguageModelV4Prompt): StepPlan {
  const { request, results, hasFiles, planMode } = readTurn(prompt);
  const lower = request.toLowerCase();
  const last = results.at(-1);

  if (/\bfail\b|\bcrash\b/.test(lower) && results.length === 0) {
    return {
      reasoning: 'The owner asked for a failure, so this run errors on purpose.',
      fail: 'The mock model was asked to fail.',
    };
  }

  if (last?.toolName === 'askChoice') {
    const answer = (last.output as { answer?: string } | undefined)?.answer ?? 'landing';
    return buildStep(`${answer} ${request}`);
  }

  if (last?.toolName === 'readFile' && typeof (last.output as { path?: unknown } | undefined)?.path === 'string') {
    const file = last.output as { path: string; content: string };
    if (file.path === 'styles.css') {
      const accent = accentFrom(request) ?? '#6e56cf';
      return {
        text: 'Updating the accent colour.',
        toolCalls: [{ toolName: 'writeFile', input: { path: file.path, content: recolour(file.content, accent) } }],
      };
    }
    const edit = editHtml(file.content, request);
    return {
      text: edit.summary,
      toolCalls: [{ toolName: 'writeFile', input: { path: file.path, content: edit.html } }],
    };
  }

  if (last) {
    const wrote = results.filter((r) => r.toolName === 'writeFile').length;
    const denied = last.toolName === 'deleteFile' && last.output === undefined;
    return {
      text: denied
        ? 'Understood, I left the file in place.'
        : wrote
          ? `Done. I wrote ${wrote} file${wrote === 1 ? '' : 's'}; the preview has the result. Tell me what to change next.`
          : 'Done.',
    };
  }

  if (planMode) {
    return {
      reasoning: 'Plan mode is read-only, so I only record the plan.',
      text: 'Here is how I would approach it. Switch to build mode when you want me to make the change.',
      toolCalls: [
        {
          toolName: 'updateRoadmap',
          input: {
            items: [
              { title: request.slice(0, 100) || 'Plan the app', status: 'planned' },
              { title: 'Review the result in the preview', status: 'planned' },
            ],
          },
        },
      ],
    };
  }

  if (/\bask\b|\bchoose\b|not sure|which/.test(lower)) {
    return {
      reasoning: 'The request does not say what kind of app, and that changes everything I would write.',
      text: 'One question before I start.',
      toolCalls: [
        {
          toolName: 'askChoice',
          input: { question: 'What kind of app should this be?', options: ['Todo list', 'Counter', 'Landing page'] },
        },
      ],
    };
  }

  if (/\bdelete\b|\bremove\b/.test(lower) && hasFiles) {
    return {
      reasoning: 'Removing a file is destructive, so the owner approves it first.',
      text: 'I can remove the script, which the page no longer needs.',
      toolCalls: [{ toolName: 'deleteFile', input: { path: 'app.js' } }],
    };
  }

  if (hasFiles) {
    const path = accentFrom(request) ? 'styles.css' : 'index.html';
    return {
      reasoning: `This is a change to the existing app, so I read ${path} before editing it.`,
      toolCalls: [{ toolName: 'readFile', input: { path } }],
    };
  }

  return buildStep(request);
}
