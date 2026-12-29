# 05. The web app

`apps/web` is a Next.js App Router application. This chapter covers how it is split between
Server and Client Components, how a streamed reply becomes UI, and where the high-frequency
work goes so the main thread stays free.

## Route map

```
app/
  layout.tsx                         fonts, providers
  login/page.tsx                     development sign-in
  page.tsx                           redirect to the first organisation
  org/[orgSlug]/
    layout.tsx                       sidebar + header (session, app list)
    page.tsx                         home: prompt composer + My apps
    app/[appSlug]/
      layout.tsx                     AppProvider + PreviewProvider
      (workbench)/
        layout.tsx                   resizable split: tool panel | preview
        page.tsx                     AI Editor
        visual-edit/page.tsx         Visual Editor
      users/ files/ roadmap/ versions/ code/ inspector/ gallery/
```

`(workbench)` is a route group. The AI Editor and the Visual Editor are two pages under one
layout, and the preview iframe lives in that layout. Moving between them swaps the left panel
only: the iframe is not remounted, so the app inside it keeps its state.

## What runs on the server

Every `page.tsx` and `layout.tsx` is a Server Component. They fetch from the api with
`serverApi` (`src/lib/api/server.ts`), which forwards the visitor's session cookie and
redirects to `/login` on a 401. Loaders in `src/lib/data.ts` are wrapped in React `cache`, so
a layout and the page under it can both ask for the app without a second request:

```ts
export const getAppShell = cache((orgSlug: string, appSlug: string) =>
  serverApi<AppShellData>(`/orgs/${orgSlug}/apps/${appSlug}`),
);
```

Three things are decided on the server on purpose:

| Decision | Where | Why |
| --- | --- | --- |
| Chat history is in the HTML | `(workbench)/page.tsx` passes `messages` to `ChatPanel` | The conversation paints with the page. No spinner, no client fetch, no second copy of the history request. |
| The split's widths come from a cookie | `(workbench)/layout.tsx` reads `zuesly-workbench` | The server renders the owner's saved widths, so nothing jumps after hydration. `localStorage` cannot do that. |
| Code is highlighted on the server | `features/code/highlight.ts` (`server-only`) | The browser receives coloured HTML. The highlighter and its grammars never ship to the client. |

Mutations go the other way: a Client Component calls the api, then `router.refresh()` re-runs
the Server Components that own the data. `useAction` (`src/lib/use-action.ts`) wraps that in a
transition so a list never shows its old rows between the write and the re-read.

## What runs on the client

Client Components are the interactive leaves, grouped by feature under `src/features/`. A
feature imports another feature only through its `index.ts`, and the dependency graph has no
cycles:

```
gallery ─▶ replay ─▶ chat ─▶ inspector
                      │  ├─▶ composer
                      │  └─▶ preview
visual-editor ───────────────▶ preview
```

`tools/structure-lint` enforces this, along with one component per file and a 150-line cap on
`.tsx` files.

## From stream to UI

The chat is `useChat` from `@ai-sdk/react`, configured in `features/chat/use-zuesly-chat.ts`:

```ts
const chat = useChat<ZueslyUIMessage>({
  id: threadId,
  messages: initialMessages,   // from the Server Component
  transport,
  resume,                      // true when the thread has a live run
  throttle: 50,
  experimental_queue: true,
  sendAutomaticallyWhen: (state) =>
    lastAssistantMessageIsCompleteWithToolCalls(state) ||
    lastAssistantMessageIsCompleteWithApprovalResponses(state),
  onData: (part) => {
    if (part.type === 'data-agent-phase') setPhase(part.data);
    if (part.type === 'data-preview-refresh') preview.reload();
  },
});
```

Notes on each choice:

- **The request carries one message.** The server owns the history, so
  `prepareSendMessagesRequest` sends only the last message, the trigger and the mode.
- **`resume`** makes the hook call `GET /api/chat/:id/stream` on mount. The api answers 204
  when nothing is running, or replays the live run from its first chunk.
- **`throttle: 50`** caps React commits at about twenty a second. Stream processing and
  callbacks are not delayed, only rendering.
- **`sendAutomaticallyWhen`** posts the assistant message back when the owner has answered a
  client-side tool (`askChoice`) or an approval (`deleteFile`), so the agent continues.
- **`onData`** receives transient parts. They drive the phase label and reload the preview,
  and never enter `message.parts`.
- **Stop is two calls.** Aborting the fetch only disconnects this tab; the run continues on
  the server. `stop()` therefore calls `POST /api/chat/:id/stop` first.

### Generative UI is one switch

The server never sends markup. It sends typed parts, and `features/chat/parts/message-part.tsx`
maps each part type to a component:

```tsx
switch (part.type) {
  case 'text':            return <TextPart … />;
  case 'reasoning':       return <ReasoningPart … />;
  case 'tool-writeFile':  return <WriteFilePart part={part} />;
  case 'tool-askChoice':  return <AskChoicePart part={part} />;
  case 'tool-deleteFile': return <DeleteFilePart part={part} />;
  case 'data-version':    return <VersionPart data={part.data} />;
  …
}
```

`ZueslyMessagePart` is derived from the same zod schemas the api attaches `execute` to
(`packages/contracts/src/tools.ts`), so `part.input` and `part.output` are typed per tool and
per state. Inside a component the tool's `state` decides what to draw. `WriteFilePart` reads
`part.input?.content` while the state is `input-streaming`, which is how the file appears as
the model types it.

The **Component Library** page (`/gallery`) renders every part in every state through this
same switch, from fixtures, and plays a hand-written stream through `readUIMessageStream` so
the wire and the resulting UI can be watched side by side.

## The stream inspector: a worker and patches

![One response body feeds useChat and, through a worker, the inspector](images/frontend-stream-fanout.svg)

The inspector shows every chunk of a run: what was sent, what kind it is, and what the client
did with it. It must not slow the chat down, so it shares nothing with `useChat` except the
bytes.

1. `recordingFetch` (`features/chat/chat-transport.ts`) tees the response body. One branch
   goes back to `useChat` untouched.
2. The other branch is read on the main thread and each `ArrayBuffer` is transferred to
   `sse.worker.ts`. Transfer moves ownership; nothing is copied.
3. The worker parses SSE frames (`sse-parser.ts`), describes each chunk
   (`describe-chunk.ts`) and folds consecutive deltas of one part into a single row
   (`fold-events.ts`).
4. Every 48ms the worker posts a batch of **patch operations**, never the whole list:

   ```ts
   type StreamOp =
     | { op: 'add'; event: StreamEvent }
     | { op: 'grow'; seq: number; count: number; bytes: number; preview: string };
   ```

5. `inspector-store.ts` queues batches and applies them once per animation frame. Rows are
   patched in place and a `version` counter changes in a Zustand store; components re-render on
   the counter. The list is virtualised, so only rows in view exist in the DOM.

A reply of two thousand text deltas is therefore one row that grows, a few dozen small
messages across the worker boundary, and at most one React commit per frame.

The **Stream Inspector** page loads recorded runs from Postgres through the same worker, and
its replay panel rebuilds the message at any chunk index with `readUIMessageStream`, the
reducer `useChat` itself runs. Scrubbing shows exactly what the chat showed at that chunk.

## The composer

The input is a TipTap (ProseMirror) editor used as plain text
(`features/composer/use-composer-editor.ts`). Compared with a `<textarea>` it grows with its
content, keeps undo history across programmatic inserts such as dictation, and can later hold
inline nodes like file mentions. Formatting marks are disabled and the value is read with
`editor.getText()`.

- **Enter** sends, **Shift+Enter** adds a line, and an IME composition is never interrupted.
- **Images** are read as data URLs and sent as `file` parts of the user message, capped at
  three images of 600 KB.
- **Dictation** uses the browser's `SpeechRecognition` where it exists; the button is absent
  where it does not.
- **Mode** (Build or Plan) is read at send time, so automatic follow-ups keep it.
- While a run is live the send button stops it when the input is empty and queues the message
  otherwise.

## What is kept on the device

Server data is never cached in the browser. Threads, messages, files and versions are fetched on
the server and painted once; a stale copy shown first and then swapped would move under the
reader, and the fetch it saves is fast.

IndexedDB holds only what has no server copy, so there is nothing to swap:

| Data | Store | Why |
| --- | --- | --- |
| Unsent composer text and images, per thread and for the home prompt | `features/composer/draft-store.ts` | A reload or a closed tab loses nothing |
| The last ten finished stream inspector runs | `features/inspector/inspector-store.ts` | Live captures survive a reload |

Both are Zustand stores using `persist` with the adapter in `lib/local-data/idb-storage.ts`:

```ts
storage: createIdbStorage<Saved>('inspector', { writeDelayMs: 1500 }),
partialize: (state) => ({
  runs: state.runs.filter((run) => run.status !== 'streaming').slice(-MAX_SAVED_RUNS),
}),
```

The adapter stores objects by structured clone instead of JSON strings, and debounces writes. The
inspector store changes every animation frame while a run streams; with a debounce and only
finished runs kept, persistence costs one clone after the stream goes quiet. Each store has its
own database, because a second object store added to an existing database at the same version is
never created.

Everything registers a purge in `lib/local-data/registry.ts`, and signing out runs them all, so
drafts and captured runs do not stay behind for the next person on the device.

## The preview panel and the bridge

`features/preview/preview-store.ts` is a small external store, one per open app. The chat
reloads the preview through it, the console drawer reads log lines from it, and the Visual
Editor reads the current selection from it, without any of them owning the iframe.

The iframe is sandboxed without `allow-same-origin`, so its origin is opaque and
`event.origin` is the string `"null"`. The store identifies the frame by
`event.source === frame.contentWindow` instead.

One race is handled explicitly. The iframe is in the server HTML and can finish loading
before the client attaches to it, so its `ready` announcement would be lost. The store sends a
`ping` when the frame is attached and again on its `load` event, and the bridge answers each
with `ready`.

Chapter 06 covers the bridge protocol and the security boundary.

## Why navigation feels instant

- Section pages are Server Components behind a shared layout, so a navigation renders one
  page segment, not the shell.
- `experimental.staleTimes` in `next.config.ts` keeps visited segments in the client router
  cache, so going back to a section does not refetch it.
- `loading.tsx` under the app segment answers a navigation at once with a skeleton.
- `<Link>` prefetches the sections in the sidebar.
- The api is called from the server over the internal network; the browser makes no data
  requests on a section load.

## Checks

| Command | What it proves |
| --- | --- |
| `pnpm --filter @zuesly/web typecheck` | Types, including every part and tool state |
| `pnpm --filter @zuesly/web test` | SSE parser at every byte split, event folding, tree, CSS helpers |
| `pnpm --filter @zuesly/web build` | The production build and route table |
| `pnpm structure` | Feature boundaries, one component per file, file size caps |
