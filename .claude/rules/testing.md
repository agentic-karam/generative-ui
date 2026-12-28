---
paths:
  - "apps/**/*.test.ts"
  - "apps/**/*.test.tsx"
  - "apps/api/test/**"
  - "packages/**/*.test.ts"
  - "tools/**/*.test.mjs"
  - ".claude/hooks/*.test.mjs"
---

# Testing

- Tests are risk-based, not coverage-based. Always tested: authorisation on every read and write, the chat and stream contract, resume and stop, persistence in `onEnd`, rate limits, migrations, contracts schemas, and any new logic with a branch in it.
- A test's name is a sentence about behaviour: `a second send while a run is active is refused`. No `should`, no function names.
- See a new test fail for the right reason before making it pass. For a bug fix, the failing test comes first and reproduces the report.
- Assert on what a caller observes: the response, the stored row read back through the service, the rendered output. Not on which internal function was called.
- Api tests in `apps/api/test/` run the real app (`createApp()`), real Postgres and real Redis, with the mock model. Do not mock the database or Redis. Each test creates its own account and data and leaves other tests' rows alone.
- Stream tests read the response to the end and assert on the sequence of parts; set the mock delay to zero. Cover: a full run, a dropped connection that resumes, an explicit stop, a tool error.
- Component tests use Testing Library queries by role and label. No snapshot of a whole tree; no test ids where a role exists.
- No sleeps. Wait on a condition. No test that depends on another test's order, the clock, or the network.
- A flaky test is a bug: fix it or delete it, never retry it.
- Credential-shaped fixtures are built at run time, so no scanner flags the file.
- `tools/` and hook tests use `node --test` and nothing else: no dependency, a temp directory for any file they write.
