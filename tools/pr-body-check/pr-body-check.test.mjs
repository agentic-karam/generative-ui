import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkBody } from './pr-body-check.mjs';

const good = `## Why
Stopping a resumed stream left the model request running.

## What changed
The stop route aborts the run and closes the stored stream.

## Decisions
None: the docs prescribe this shape.

## Verification
- Typecheck and lint: \`pnpm typecheck && pnpm lint\` clean at abc1234
- Unit: \`pnpm --filter @zuesly/api test\` 41 passed
- Integration: \`pnpm --filter @zuesly/api test:integration\` 9 passed
- Browser: not owed: no interface change

## Risk
A stop racing the final chunk; covered by the integration test.
`;

test('a complete description passes', () => {
  assert.deepEqual(checkBody(good), []);
});

test('a missing or comment-only section is reported', () => {
  assert.match(checkBody(good.replace(/## Risk[\s\S]*/, ''))[0], /"## Risk" is missing/);
  assert.match(checkBody(good.replace(/Stopping a resumed.*\n/, '<!-- why -->\n'))[0], /"## Why" is empty/);
});

test('every rung needs a result or a reason it is not owed', () => {
  assert.match(checkBody(good.replace(/- Unit:.*\n/, ''))[0], /no "Unit:" line/);
  assert.match(checkBody(good.replace(/- Unit:.*\n/, '- Unit:\n'))[0], /"Unit:" is blank/);
  assert.match(checkBody(good.replace('not owed: no interface change', 'not owed'))[0], /without a reason/);
});

test('the untouched pull request template fails, so it cannot be submitted as is', () => {
  const template = readFileSync(new URL('../../.github/pull_request_template.md', import.meta.url), 'utf8');

  assert.ok(checkBody(template).length >= 5);
  assert.ok(!checkBody(template).some((problem) => problem.includes('is missing')));
});
