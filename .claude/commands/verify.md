---
description: Climb the verification ladder for the current change and report the evidence
argument-hint: "[base ref, default origin/main]"
---

Verify the current change with the `verify-change` skill. Base: `$ARGUMENTS` (default `origin/main`, or the working tree if there is no such ref).

1. List what changed (`git diff --name-only <base>...HEAD` plus `git status --porcelain`) and decide which rungs it owes, using the table in `CLAUDE.md`. Say which and why in one line each.
2. Run each owed rung, lowest first, and stop at the first failure. Fix the code, never the gate, then start again from rung 1.
3. For each new or changed test, show it failing without the change.
4. For rung 4, use the `browser-proof` skill: drive the flows the change affects and capture screenshots, the console and the network.
5. Report in the shape of the pull request's Verification section: one line per rung with the command, the commit (`git rev-parse --short HEAD`) and the tail of its real output, or `not owed: <reason>`.

State plainly anything that was not run, could not be run, or was only partly covered. Never report a rung as passed from memory of an earlier run.
