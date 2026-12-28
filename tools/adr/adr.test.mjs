import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkAdrs, listAdrs, newAdr } from './adr.mjs';

const repo = () => mkdtempSync(join(tmpdir(), 'adr-'));

test('a repo with no docs/adr lists nothing and checks clean', () => {
  const root = repo();

  assert.deepEqual(listAdrs(root), []);
  assert.deepEqual(checkAdrs(root), []);
});

test('new creates numbered, slugged, proposed records that pass the check', () => {
  const root = repo();

  assert.equal(
    newAdr(root, 'Preview runs in a sandboxed, cross-origin iframe', '2026-01-02'),
    '0001-preview-runs-in-a-sandboxed-cross-origin-iframe.md',
  );
  assert.equal(newAdr(root, 'Persist in onEnd', '2026-01-03'), '0002-persist-in-onend.md');
  assert.deepEqual(
    listAdrs(root).map(({ number, status, title }) => [number, status, title]),
    [
      ['0001', 'Proposed', 'Preview runs in a sandboxed, cross-origin iframe'],
      ['0002', 'Proposed', 'Persist in onEnd'],
    ],
  );
  assert.match(readFileSync(join(root, 'docs/adr/0002-persist-in-onend.md'), 'utf8'), /^Date: 2026-01-03$/m);
  assert.deepEqual(checkAdrs(root), []);
  assert.throws(() => newAdr(root, '!!!', '2026-01-04'), /needs a title/);
});

test('check reports a gap in the numbers, an unknown status and a missing superseder', () => {
  const root = repo();

  newAdr(root, 'One', '2026-01-02');
  writeFileSync(join(root, 'docs/adr/0003-three.md'), '# 0003. Three\n\nStatus: Maybe\n');
  assert.deepEqual(
    checkAdrs(root).map((problem) => problem.replace(/^[^:]+: /, '')),
    ['expected number 0002; numbers are contiguous from 0001', 'unknown status "Maybe"'],
  );

  writeFileSync(join(root, 'docs/adr/0003-three.md'), '# 0003. Three\n\nStatus: Superseded by 0009\n');
  assert.match(checkAdrs(root).at(-1), /0009, which does not exist/);
});
