import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSecretValue } from '../lib/secret-patterns.mjs';
import { addedLines, scan } from './secret-scan.mjs';

// Built at run time so this file holds nothing a scanner would flag.
const apiKey = `sk-${'a1B2'.repeat(8)}`;
const githubToken = `ghp_${'x9'.repeat(18)}`;
const remoteDb = ['postgres://zuesly', 'hunter2hunter2@db.example.com/zuesly'].join(':');

test('credential-shaped values are recognised, local defaults and placeholders are not', () => {
  assert.equal(findSecretValue(`const key = "${apiKey}"`), 'an API key');
  assert.equal(findSecretValue(githubToken), 'a GitHub token');
  assert.equal(findSecretValue(remoteDb), 'a database URL with a password');
  assert.equal(findSecretValue(`-----BEGIN RSA PRIVATE ${'KEY'}-----`), 'a private key');

  for (const fine of [
    'postgres://zuesly:zuesly-local@localhost:5432/zuesly',
    'redis://default:devpassword@redis:6379',
    'DATABASE_URL=postgres://user:<password>@<host>/db',
    'const apiKey = env.MODEL_API_KEY;',
    'sk-short',
  ]) {
    assert.equal(findSecretValue(fine), undefined, fine);
  }
});

test('env files and build output are refused by path; the example file is allowed', () => {
  const paths = ['apps/api/.env', '.env.local', 'apps/web/.next/server/app.js', 'certs/dev.pem'];

  assert.equal(scan(paths.map((path) => ({ path, added: '' }))).length, paths.length);
  assert.deepEqual(scan([{ path: 'apps/api/.env.example', added: 'MODEL_API_KEY=\n' }]), []);
  assert.deepEqual(
    scan([{ path: 'apps/api/src/env.ts', added: 'export const env = schema.parse(process.env);\n' }]),
    [],
  );
});

test('only added lines are scanned', () => {
  const diff = [
    'diff --git a/apps/api/src/model.ts b/apps/api/src/model.ts',
    '--- a/apps/api/src/model.ts',
    '+++ b/apps/api/src/model.ts',
    '@@ -3 +3 @@',
    `-const key = "${apiKey}";`,
    '+const key = env.MODEL_API_KEY;',
    'diff --git a/x.ts b/x.ts',
    '--- /dev/null',
    '+++ b/x.ts',
    '@@ -0,0 +1 @@',
    `+export const token = "${githubToken}";`,
  ].join('\n');
  const files = addedLines(diff);

  assert.deepEqual(
    files.map((f) => f.path),
    ['apps/api/src/model.ts', 'x.ts'],
  );
  assert.deepEqual(
    scan(files).map((problem) => problem.split(':')[0]),
    ['x.ts'],
  );
});
