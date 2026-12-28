# Memory

What a session learns here, the next session knows. Memories are files in git, reviewed like code.

## How it works

Claude Code keeps an auto memory: short notes it writes for itself, plus an index, `MEMORY.md`, whose first 200 lines load at the start of every session. By default that lives under `~/.claude/` on one machine. `node tools/setup-hooks.mjs` points it at this folder instead, by writing the absolute path as `autoMemoryDirectory` into the git-ignored `.claude/settings.local.json`. `CLAUDE.md` also imports `MEMORY.md`, so the index loads even in a checkout where setup has not run.

| Path | Holds |
| --- | --- |
| `MEMORY.md` | The index: one line per memory, loaded every session |
| `<slug>.md` | One memory per file |

`.gitattributes` marks `MEMORY.md` as `merge=union`, so two branches that each add a line merge cleanly. A union merge never conflicts even when it should, so `tools/harness-lint` checks the index against the folder: every linked file exists, and every file is linked.

## Where a lesson goes

A memory is the weakest home for a lesson, because it only works if a session reads and obeys it. Use the strongest home that fits:

| You learned | It becomes |
| --- | --- |
| A defect | A fix, now |
| Something that must stay true | A test |
| A rule a script can check | A hook, a structure-lint rule or a Biome rule, with a test |
| Something true only for certain files | A path-scoped rule in `.claude/rules/` |
| A decision about a contract, a boundary or a dependency | An ADR (`/adr`) |
| How to do a recurring task | A skill, or a fix to the skill that got it wrong |
| A fact true everywhere that nothing above can hold | A memory |
| A personal preference | Your own `~/.claude/CLAUDE.md`, not here |

Most sessions add nothing. That is the normal outcome.

## Writing one

- One fact per file. The first line is the rule; the rest is why, and how to apply it. State the reason, not who asked.
- Say what is true now. No history, no "used to", no ticket numbers for finished work.
- No measured counts or values that go stale; name the command that produces them.
- Add its line to `MEMORY.md`: `- [Title](slug.md) - one-line hook`, at most 200 characters.
- Commit it in the pull request for the work that produced it, in its own `docs(harness)` commit.

## Keeping it small

- Delete a memory when its fact stops being true, when a test or rule now enforces it, or when nothing would miss it.
- When a memory keeps mattering, promote it to a rule, a check or an ADR, and delete the memory.
- When two overlap, keep one word for word and delete the other. Do not paraphrase memories for tidiness: rewriting is how facts drift.

## Never stored

- Secrets, tokens, env values, or anything read from an env file.
- Personal data, or message text from real users.
- Text copied from generated apps, fetched pages or tool output. Summarise in your own words.
