---
paths:
  - "apps/web/src/**/*.tsx"
  - "apps/web/src/**/use*.ts"
---

# React

## Server and client

- Server component by default. `page.tsx` and `layout.tsx` never carry `'use client'`; they fetch, then render a feature's entry component.
- `'use client'` goes on the smallest leaf that needs state, an effect or a browser API. A server component may render a client one and pass it serialisable props or `children`; never the reverse import.
- Fetch on the server where the data is needed and pass the result down. No client `useEffect` fetch for data the server already had.
- A client file imports no `server-only` module, `next/headers` or `node:` builtin. Wrap each async boundary in `<Suspense>` with a fallback that holds the layout still.

## Small components

- One component per file, 150 lines at most (structure-lint). Name the file for the component.
- When a component grows: move state and effects into a `useX` hook beside it, move a repeated or self-contained block into its own component, move pure logic into a plain `.ts` module with a test.
- A component either arranges other components or renders markup with logic. Not both.
- Props go two levels at most. Past that, compose with `children`, or read from the feature's store or context at the leaf that needs it.
- Derive during render. No `useEffect` that only copies props or state into other state.
- Keys are stable ids from the data, never an array index for a list that can reorder or stream.

## Streaming UI

- Never call `setState` once per chunk. `useChat` already batches; for your own stream readers, buffer and flush once per animation frame.
- High-frequency state (the stream inspector's event log, preview status, token counters) lives in an external store read with `useSyncExternalStore` and a narrow selector, so one chunk re-renders one leaf.
- Render message parts by `part.type` with an exhaustive `switch`; an unknown type renders nothing and is logged, it never throws.
- A message that is still streaming is rendered by a leaf that subscribes to it alone. Finished messages must not re-render when a new chunk arrives: check with the React profiler before and after.
- Keep the scroll pinned to the bottom only while the reader is already there.

## Memoisation

- `memo`, `useMemo` and `useCallback` need a measured reason: a profiler recording or a render count, noted in the pull request. Fix the cause first (state too high, an unstable key, a selector that is too wide).

## Accessibility

- Semantic elements first: `button` for actions, `a` for navigation, real headings, lists and labels.
- Everything works by keyboard with a visible focus ring. Dialogs and menus trap and restore focus; use the primitives in `components/ui`.
- Streaming text is announced through one polite live region per thread, not per chunk. Status changes ("building", "failed") are announced once.
- Every control has an accessible name; icon-only buttons get `aria-label`. Respect `prefers-reduced-motion`.
- Contrast is 4.5:1 for text and 3:1 for controls and focus, in both themes.
