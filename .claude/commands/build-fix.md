---
description: Fix failing typecheck, lint, structure, test or build checks with minimal changes
argument-hint: "[a failing command, default: all static checks]"
---

Make the checks pass without changing behaviour or loosening a gate.

1. Run `$ARGUMENTS`, or by default, in order: `pnpm typecheck`, `pnpm lint`, `node tools/structure-lint/structure-lint.mjs`, `pnpm test:harness`, `pnpm build`.
2. Take the first failing command. Group its errors by root cause; one wrong type often produces twenty errors.
3. Hand each root cause to the `build-error-resolver` agent with the command and the relevant output, one at a time, so fixes do not collide.
4. Re-run the full list from the top after each fix until all pass.

Stop and report instead of forcing it when a failure needs a design decision: a contract change, a moved boundary, a new dependency, a test asserting the wrong thing. Report each root cause, its fix, and the final output of every command.
