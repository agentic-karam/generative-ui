---
description: Review the current change with independent, blind reviewers
argument-hint: "[base ref, default origin/main]"
---

Review the change between `$ARGUMENTS` (default `origin/main`) and `HEAD`. You wrote it, so you do not review it.

1. Resolve the two commits: `git merge-base <base> HEAD` and `git rev-parse HEAD`. Uncommitted work is reviewed as "working tree".
2. List the changed files and choose reviewers:
   - `code-reviewer`: always.
   - `ai-sdk-reviewer`: anything importing `ai` or `@ai-sdk/*`, or touching `apps/api/src/agent`, the chat route or service, `packages/contracts/src/messages.ts` or `tools.ts`, or `apps/web/src/features/chat`.
   - `security-reviewer`: routes, `http/`, auth, sessions, authz, preview, files, agent tools, env or config, headers.
   - `ui-reviewer`: anything under `apps/web`. It needs the app running; give it the flows to drive, not the diff.
3. Start them in parallel, each as a separate agent. Give each only the base and head (and, for `ui-reviewer`, the flows and a screenshot directory). Do not summarise the change, explain your reasoning, or say what you think is fine.
4. Run the `ponytail-review` skill on the diff yourself for what the change can lose.
5. Collect the findings. For each: verify it against the code, then fix it, or say why it is wrong with the file and line that shows it. A finding names a class: search the diff for the same mistake elsewhere before moving on.
6. After fixes, run `/verify` again, and re-run any reviewer whose blocker you fixed.

Report: each finding with its outcome (fixed in which file, or declined and why), and the reviewers' final verdicts.
