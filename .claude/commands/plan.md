---
description: Plan a change before writing code - what it must reach, the smallest design, and the proof it owes
argument-hint: <what to build or fix>
---

Plan this, and write no code: $ARGUMENTS

1. **Read first.** The code the change touches, the rules in `.claude/rules/` for those paths, and the ADRs that govern the area (`node tools/adr/adr.mjs list`). For any AI SDK call involved, read its page in `apps/api/node_modules/ai/docs` now (skill `ai-sdk-docs`) and note anything that differs from what you expected.
2. **Search before designing.** Grep for what already does this, or half of it: a component in `components/ui`, a hook, a service, a contracts schema, a platform feature, an installed dependency.
3. **List every place the change must reach**, in order: contracts, migration, service, route, agent tool, client state, component, tests, docs.
4. **Give the smallest design that fully solves it.** Name which feature folder owns each new file, where the server/client boundary sits, what is persisted and where, and what happens on reload, on a dropped stream, on stop, and in a second tab. Say what you are leaving out.
5. **Name the alternatives that lost**, each with its specific reason. These go in the pull request's Decisions section.
6. **Name the proof it owes**: which rungs of the ladder in `CLAUDE.md`, the exact commands, and for rung 4 the flows to drive in the browser.
7. If it changes contracts, the schema, the stream protocol, the preview sandbox or a feature boundary, or adds a dependency, hand the plan to the `architect` agent and fold its answer in. Say whether it needs an ADR.

End with open questions only the owner can answer, if any. Otherwise say the plan is ready to build.
