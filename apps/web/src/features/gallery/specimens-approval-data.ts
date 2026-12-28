import type { SpecimenGroup } from './specimens';

/** The approval tool, the one-line tools and the data parts. */
export const APPROVAL_AND_DATA_SPECIMENS: SpecimenGroup[] = [
  {
    heading: 'deleteFile',
    summary: 'A tool behind toolApproval. The server will not execute it until the owner answers.',
    specimens: [
      {
        title: 'approval-requested',
        note: 'Answered with addToolApprovalResponse.',
        part: {
          type: 'tool-deleteFile',
          toolCallId: 'call_7',
          state: 'approval-requested',
          input: { path: 'app.js' },
          approval: { id: 'approval_1' },
        },
      },
      {
        title: 'output-available',
        note: 'Approved and executed.',
        part: {
          type: 'tool-deleteFile',
          toolCallId: 'call_8',
          state: 'output-available',
          input: { path: 'app.js' },
          output: { path: 'app.js', deleted: true },
        },
      },
      {
        title: 'output-denied',
        note: 'The owner said no.',
        part: {
          type: 'tool-deleteFile',
          toolCallId: 'call_9',
          state: 'output-denied',
          input: { path: 'app.js' },
          approval: { id: 'approval_2', approved: false },
        },
      },
    ],
  },
  {
    heading: 'Read-only tools and the roadmap',
    summary: 'One-line cards. The roadmap card opens to the items the agent planned.',
    specimens: [
      {
        title: 'readFile, running',
        note: 'Shimmer while the server reads.',
        part: { type: 'tool-readFile', toolCallId: 'call_10', state: 'input-available', input: { path: 'index.html' } },
      },
      {
        title: 'listFiles, done',
        note: '',
        part: {
          type: 'tool-listFiles',
          toolCallId: 'call_11',
          state: 'output-available',
          input: {},
          output: {
            files: [
              { path: 'index.html', bytes: 650 },
              { path: 'styles.css', bytes: 1400 },
            ],
          },
        },
      },
      {
        title: 'updateRoadmap, done',
        note: '',
        part: {
          type: 'tool-updateRoadmap',
          toolCallId: 'call_12',
          state: 'output-available',
          input: {
            items: [
              { title: 'Build the first version', status: 'done' },
              { title: 'Dark mode', status: 'planned' },
            ],
          },
          output: { count: 2 },
        },
      },
    ],
  },
  {
    heading: 'Data parts',
    summary:
      'Typed JSON the server writes into the message. Persistent ones are stored; transient ones only reach onData.',
    specimens: [
      {
        title: 'data-version',
        note: 'Persistent: still in the message after a reload.',
        part: { type: 'data-version', data: { versionId: 'v_1', number: 4, label: 'Changed 3 files', fileCount: 3 } },
      },
    ],
  },
];
