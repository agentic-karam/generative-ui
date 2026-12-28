import type { ZueslyMessagePart } from '@zuesly/contracts';
import { APPROVAL_AND_DATA_SPECIMENS } from './specimens-approval-data';

export type Specimen = { title: string; note: string; part: ZueslyMessagePart };
export type SpecimenGroup = { heading: string; summary: string; specimens: Specimen[] };

const CSS =
  ':root { --accent: #6e56cf; }\nbody { font-family: system-ui; margin: 0; }\n.card { border-radius: 16px; padding: 32px; }';

/** Every generative component, in every state the stream can put it in. The gallery renders these with the chat's own switch. */
export const SPECIMEN_GROUPS: SpecimenGroup[] = [
  {
    heading: 'Text and reasoning',
    summary: 'Built from text-* and reasoning-* chunks. `state` is "streaming" until the matching end chunk.',
    specimens: [
      {
        title: 'Text, streaming',
        note: 'Markdown cut mid-sentence still renders.',
        part: {
          type: 'text',
          state: 'streaming',
          text: 'I will build **a todo list** with three files:\n\n- `index.html`\n- `styles.css`\n- `app.j',
        },
      },
      {
        title: 'Reasoning, streaming',
        note: 'Open while the model thinks.',
        part: {
          type: 'reasoning',
          state: 'streaming',
          text: 'The owner wants a todo list. One HTML file, one stylesheet',
        },
      },
      {
        title: 'Reasoning, done',
        note: 'Folds to "Thought".',
        part: {
          type: 'reasoning',
          state: 'done',
          text: 'A todo page fits: one HTML file, one stylesheet, one script.',
        },
      },
    ],
  },
  {
    heading: 'writeFile',
    summary: 'A server-executed tool. Its input streams, so the file appears as the model types it.',
    specimens: [
      {
        title: 'input-streaming',
        note: '`input` is the partial object parsed from the JSON so far.',
        part: {
          type: 'tool-writeFile',
          toolCallId: 'call_1',
          state: 'input-streaming',
          input: { path: 'styles.css', content: CSS.slice(0, 70) },
        },
      },
      {
        title: 'input-available',
        note: 'Input complete; the server is executing.',
        part: {
          type: 'tool-writeFile',
          toolCallId: 'call_2',
          state: 'input-available',
          input: { path: 'styles.css', content: CSS },
        },
      },
      {
        title: 'output-available',
        note: 'The tool returned.',
        part: {
          type: 'tool-writeFile',
          toolCallId: 'call_3',
          state: 'output-available',
          input: { path: 'styles.css', content: CSS },
          output: { path: 'styles.css', bytes: CSS.length, created: true },
        },
      },
      {
        title: 'output-error',
        note: 'The tool threw; the model sees the error and can recover.',
        part: {
          type: 'tool-writeFile',
          toolCallId: 'call_4',
          state: 'output-error',
          input: { path: 'styles.css', content: CSS },
          errorText: 'Plan mode is read-only.',
        },
      },
    ],
  },
  {
    heading: 'askChoice',
    summary: 'A tool with no server execute. The browser supplies the output with addToolOutput.',
    specimens: [
      {
        title: 'input-available',
        note: 'The stream has ended; the run waits on the owner.',
        part: {
          type: 'tool-askChoice',
          toolCallId: 'call_5',
          state: 'input-available',
          input: { question: 'What kind of app should this be?', options: ['Todo list', 'Counter', 'Landing page'] },
        },
      },
      {
        title: 'output-available',
        note: 'Answered; the message was posted back.',
        part: {
          type: 'tool-askChoice',
          toolCallId: 'call_6',
          state: 'output-available',
          input: { question: 'What kind of app should this be?', options: ['Todo list', 'Counter', 'Landing page'] },
          output: { answer: 'Counter' },
        },
      },
    ],
  },
  ...APPROVAL_AND_DATA_SPECIMENS,
];
