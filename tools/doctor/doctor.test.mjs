import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { checkServices } from '../lib/services.mjs';
import { checkEnvFiles, checkToolchain, checkVersion, missingEnvKeys } from './doctor.mjs';

test('a major requirement is a floor; an exact requirement must match', () => {
  assert.equal(checkVersion('node', '24.3.0', '24').ok, true);
  assert.equal(checkVersion('node', '22.22.2', '24').ok, false);
  assert.match(checkVersion('node', '22.22.2', '24').detail, /need >= 24/);
  assert.equal(checkVersion('pnpm', '11.28.5', '11.28.5').ok, true);
  assert.equal(checkVersion('pnpm', '11.0.0', '11.28.5').ok, false);
  assert.match(checkVersion('docker', undefined, '24').detail, /not found/);
});

test('toolchain requirements are read from the root package.json', () => {
  const root = mkdtempSync(join(tmpdir(), 'doctor-'));

  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ packageManager: 'pnpm@11.28.5', engines: { node: '>=24' } }),
  );

  const results = checkToolchain(root, { node: '24.1.0', pnpm: '11.28.5', docker: '29.8.0', compose: '2.40.0' });

  assert.deepEqual(
    results.map((r) => r.ok),
    [true, true, true, true],
  );
  assert.equal(
    checkToolchain(root, { node: '22.0.0', pnpm: '11.28.5', docker: '29.8.0', compose: '2.40.0' })[0].ok,
    false,
  );
});

test('env files are compared by key name, and no value appears in the result', () => {
  const marker = 'do-not-print-me';
  const example = 'DATABASE_URL=\nREDIS_URL=\n# comment\nexport MODEL_API_KEY=\n';

  assert.deepEqual(missingEnvKeys(example, `DATABASE_URL=${marker}\n`), ['REDIS_URL', 'MODEL_API_KEY']);

  const root = mkdtempSync(join(tmpdir(), 'doctor-'));

  mkdirSync(join(root, 'apps/api'), { recursive: true });
  mkdirSync(join(root, 'apps/web'), { recursive: true });
  writeFileSync(join(root, 'apps/api/.env.example'), example);
  writeFileSync(join(root, 'apps/api/.env'), `DATABASE_URL=${marker}\nREDIS_URL=${marker}\n`);
  writeFileSync(join(root, 'apps/web/.env.example'), 'NEXT_PUBLIC_API_URL=\n');

  const results = checkEnvFiles(root);

  assert.deepEqual(
    results.map(({ name, ok }) => [name, ok]),
    [
      ['apps/api/.env', false],
      ['apps/web/.env', false],
    ],
  );
  assert.match(results[0].detail, /lacks MODEL_API_KEY/);
  assert.match(results[1].detail, /missing; copy/);
  assert.ok(!JSON.stringify(results).includes(marker));
});

test('a listening port is up, a closed one is down and free', async () => {
  const server = createServer().listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const open = server.address().port;
  const closed = await new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address();

      probe.close(() => resolve(port));
    });
  });
  const results = await checkServices(
    [
      { name: 'open', tcp: open },
      { name: 'closed', tcp: closed },
      { name: 'not-http', tcp: open, http: '/health' },
    ],
    500,
  );

  server.close();
  assert.deepEqual(
    results.map((r) => r.state),
    ['up', 'down', 'blocked'],
  );
});
