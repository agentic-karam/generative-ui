---
name: ai-sdk-docs
description: >
  Look an AI SDK API up in the documentation and source bundled with the installed
  package before writing or reviewing code that uses it. Use before any code that
  imports from `ai`, `@ai-sdk/react` or a provider package; when a type error
  mentions an AI SDK symbol; when choosing between data parts, metadata and
  transient parts; when working on streaming, resume, stop, persistence, tools or
  the agent loop; and whenever you are about to type an AI SDK option from memory.
---

# AI SDK docs

Zuesly runs `ai@7` and `@ai-sdk/react@4`. That major is newer than model training, so anything you remember describes an older API that still half-works: names were renamed, helpers moved, callbacks changed shape. The installed package ships the docs and the source for exactly the version in use. Read them first, every time. The lookup takes seconds; a remembered v6 call costs a review round.

## Where things are

pnpm links packages per workspace, so there is no root `node_modules/ai`. Use the api's copy:

```
AI=apps/api/node_modules/ai
```

| Need | Path |
| --- | --- |
| Guides (start here) | `$AI/docs/03-ai-sdk-core`, `$AI/docs/04-ai-sdk-ui`, `$AI/docs/03-agents` |
| One page per function, every option | `$AI/docs/07-reference/01-ai-sdk-core`, `$AI/docs/07-reference/02-ai-sdk-ui` |
| What v7 renamed or removed | `$AI/docs/08-migration-guides/23-migration-guide-7-0.mdx` |
| Symptoms and their causes | `$AI/docs/09-troubleshooting` |
| Readable TypeScript source and tests | `$AI/src` |
| Published types | `$AI/dist/*.d.ts` |
| Installed version | `$AI/package.json` |
| React hooks | `apps/web/node_modules/@ai-sdk/react` (its `docs/`, `src/`, `dist/`) |
| Provider options | `apps/api/node_modules/@ai-sdk/<provider>/docs` |

The package also ships its own skill at `$AI/skills/ai-sdk/SKILL.md`; read it once.

## How to look something up

1. **Find the page.** Grep the docs for the symbol, files only, then read the reference page whole:

   ```bash
   grep -rl "toUIMessageStream" $AI/docs | head
   ls $AI/docs/07-reference/01-ai-sdk-core | grep -i "stream-text"
   ```

2. **Check the rename table.** If the name you were about to type appears on the left of a heading in the migration guide, it is the old one:

   ```bash
   grep -n "^####" $AI/docs/08-migration-guides/23-migration-guide-7-0.mdx | grep -i "<name>"
   ```

3. **Settle doubts in the source.** Docs pages lag; the source does not. Find the declaration and read the option's type and JSDoc:

   ```bash
   grep -rn "export function toUIMessageStream\|export type UIMessageStreamOptions" $AI/src | head
   ```

4. **Reading `dist`.** The `.d.ts` files are bundled: `index.d.ts` is a few enormous lines and the others have hashed names. Never `grep -n` or `cat` them. Cut a window instead:

   ```bash
   grep -oh ".\{0,120\}UIMessageStreamOnEndCallback.\{0,400\}" $AI/dist/*.d.ts | head -3
   ```

5. **Prove it with the compiler.** After writing the call, `pnpm --filter @zuesly/api typecheck`. A deprecated alias still compiles, so a clean typecheck is necessary, not sufficient: step 2 is what catches aliases.

## Pages to read before touching each area

| Area | Read |
| --- | --- |
| Chat route, `useChat` | `04-ai-sdk-ui/02-chatbot.mdx`, `04-ai-sdk-ui/21-transport.mdx` |
| Persistence, loading stored messages | `04-ai-sdk-ui/03-chatbot-message-persistence.mdx`, `07-reference/01-ai-sdk-core/32-validate-ui-messages.mdx` |
| Resume and stop | `04-ai-sdk-ui/03-chatbot-resume-streams.mdx`, `09-troubleshooting/15-abort-breaks-resumable-streams.mdx`, `09-troubleshooting/14-stream-abort-handling.mdx`, `06-advanced/02-stopping-streams.mdx` |
| Data parts, transient parts | `04-ai-sdk-ui/20-streaming-data.mdx` |
| Message metadata | `04-ai-sdk-ui/25-message-metadata.mdx` |
| Tool parts and their states | `04-ai-sdk-ui/03-chatbot-tool-usage.mdx`, `03-ai-sdk-core/15-tools-and-tool-calling.mdx` |
| Agent loop, stop conditions | `03-agents/02-building-agents.mdx`, `03-agents/04-loop-control.mdx`, `07-reference/01-ai-sdk-core/16-tool-loop-agent.mdx` |
| Stream protocol on the wire | `04-ai-sdk-ui/50-stream-protocol.mdx`, `04-ai-sdk-ui/24-reading-ui-message-streams.mdx` |
| Lifecycle callbacks | `03-ai-sdk-core/65-lifecycle-callbacks.mdx` |
| Mock models and tests | `03-ai-sdk-core/55-testing.mdx` |
| Fetching user-supplied URLs | `06-advanced/11-secure-url-fetching.mdx` |

## Traps already found here

- The docs are not perfectly consistent: a few pages still show `stepCountIs` or pass `onFinish` to `toUIMessageStream`. Both are aliases kept for compatibility. Use the names in `.claude/rules/ai-sdk.md`; the migration guide is the tie-breaker.
- `fullStream` still exists on transcription and speech results. On a `streamText` result the name is `stream`.
- `useChat`'s own callback is still `onFinish`. Only the server-side callbacks became `onEnd` / `onStepEnd`.

## What to write down

In the pull request's Decisions or Verification section, name the pages you read and the installed version (`grep '"version"' $AI/package.json`). If you could not find support for a call in the docs or the source, say so; do not guess.
