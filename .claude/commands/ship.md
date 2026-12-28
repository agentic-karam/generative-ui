---
description: Take verified work to a pull request - commit hygiene, push, and a complete PR body
argument-hint: "[pull request title]"
---

Ship the current change. Do each step in order and stop at the first that fails.

1. **Branch.** Never commit on `main`. If you are on it, create `type/short-topic` first.
2. **Verify.** Run `/verify`. Do not go on with a failing or skipped rung that the change owes.
3. **Review.** Run `/code-review` if it has not run on this exact diff, and resolve every blocker.
4. **Stage by path.** `git status --porcelain`, then `git add <paths>`. No `git add -A`. Leave out anything unrelated, build output, env files and screenshots that belong in the PR, not the tree.
5. **Commit.** One logical change per commit, tests with the code they test. `type(scope): subject` in the imperative, lower-case, no full stop; the body says why, what lost, and what was left out. The hooks run Biome, structure-lint, the secret scan and commit-lint: fix what they report, never `--no-verify`. End the message with a `Co-Authored-By:` trailer naming the model.
6. **Check the series.** `node tools/commit-lint/commit-lint.mjs origin/main..HEAD`.
7. **Push.** `git push -u origin <branch>`. Never force-push `main`; on your own branch use `--force-with-lease` only after a rebase.
8. **Write the body** to a temp file from `.github/pull_request_template.md`, from the final code: the first line says what the reviewer must decide, or "Nothing to decide."; Verification carries the real commands and output from step 2 and the screenshots from rung 4. Check it: `node tools/pr-body-check/pr-body-check.mjs <file>`.
9. **Open it as a draft**: `gh pr create --draft --title "$ARGUMENTS" --body-file <file>`. The title is a Conventional Commit subject.
10. **Watch CI** (`gh pr checks --watch`). A red check is yours to fix; push the fix and update the body's Verification section in place.

Report the pull request URL, the state of every check, and anything still open. Marking it ready and merging are the owner's call.
