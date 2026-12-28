import assert from 'node:assert/strict';
import { test } from 'node:test';
import { globToRegExp, matchesAny } from './glob.mjs';

test('** crosses folders, * stays inside one segment', () => {
  assert.ok(globToRegExp('apps/web/src/**/*.tsx').test('apps/web/src/features/chat/Composer.tsx'));
  assert.ok(globToRegExp('apps/web/src/**/*.tsx').test('apps/web/src/Root.tsx'));
  assert.ok(!globToRegExp('apps/web/src/*.tsx').test('apps/web/src/features/chat/Composer.tsx'));
  assert.ok(globToRegExp('apps/api/**').test('apps/api/src/routes/chat.ts'));
});

test('braces list alternatives and dots are literal', () => {
  assert.ok(globToRegExp('**/*.{ts,tsx}').test('packages/contracts/src/index.ts'));
  assert.ok(!globToRegExp('**/*.{ts,tsx}').test('packages/contracts/src/index.tsx.map'));
  assert.ok(!globToRegExp('a.ts').test('abts'));
});

test('matchesAny takes the first glob that fits', () => {
  assert.ok(matchesAny('docs/adr/0001-x.md', ['apps/**', 'docs/**']));
  assert.ok(!matchesAny('tools/x.mjs', ['apps/**', 'docs/**']));
});
