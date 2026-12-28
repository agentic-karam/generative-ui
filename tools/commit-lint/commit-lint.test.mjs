import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintSubject, subjectOf } from './commit-lint.mjs';

test('conventional subjects pass, with or without a scope', () => {
  for (const subject of [
    'feat(web): stream tool parts into the inspector',
    'fix: resume a stream after a dropped connection',
    'refactor(api)!: move persistence into onEnd',
    'chore(deps): bump ai to 7.1.21',
    'docs: explain the resumable stream contract',
  ]) {
    assert.deepEqual(lintSubject(subject), [], subject);
  }
});

test('what git writes itself is left alone', () => {
  for (const subject of ['Merge branch main into feat/x', 'Revert "feat: x"', 'fixup! feat(web): x']) {
    assert.deepEqual(lintSubject(subject), []);
  }
});

test('each broken part gets its own message', () => {
  assert.match(lintSubject('updated the chat panel')[0], /not a Conventional Commit/);
  assert.match(lintSubject('feature(web): add x')[0], /unknown type/);
  assert.match(lintSubject('feat(frontend): add x')[0], /unknown scope/);
  assert.match(lintSubject('feat(web): Added the panel')[0], /lower-case/);
  assert.match(lintSubject('feat(web): add the panel.')[0], /full stop/);
  assert.match(lintSubject(`feat(web): ${'x'.repeat(100)}`)[0], /limit is 100/);
  assert.deepEqual(lintSubject('fix(api): SSE reconnect drops the last chunk'), []);
});

test('the subject is the first line that is not a comment', () => {
  assert.equal(subjectOf('# Please enter the message\nfeat: x\n\nbody'), 'feat: x');
});

test('as a process: exit 1 on a bad message file, 0 on a good one, 2 on no arguments', () => {
  const script = fileURLToPath(new URL('./commit-lint.mjs', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'commit-lint-'));
  const run = (message) => {
    writeFileSync(join(dir, 'MSG'), message);

    return spawnSync('node', [script, '--message-file', join(dir, 'MSG')], { encoding: 'utf8' });
  };

  assert.equal(run('wip\n').status, 1);
  assert.equal(run('feat(web): add the roadmap panel\n\nWhy: x\n').status, 0);
  assert.equal(spawnSync('node', [script]).status, 2);
});
