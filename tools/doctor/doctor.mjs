#!/usr/bin/env node
// Is this machine ready to run Zuesly? Toolchain versions, env files (key names only), ports and services.
// Usage: doctor.mjs [--strict]   --strict also fails when a service is down.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles } from '../lib/glob.mjs';
import { checkServices } from '../lib/services.mjs';

const major = (version) => Number(/(\d+)/.exec(version ?? '')?.[1]);

/** @returns {{name: string, ok: boolean, detail: string}} */
export function checkVersion(name, actual, required) {
  if (!actual) return { name, ok: false, detail: `not found; need ${required}` };

  const ok = /^\d+$/.test(required) ? major(actual) >= Number(required) : actual === required;

  return { name, ok, detail: ok ? actual : `${actual}; need ${/^\d+$/.test(required) ? `>= ${required}` : required}` };
}

const envKeys = (text) =>
  text
    .split('\n')
    .map((line) => /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/.exec(line)?.[1])
    .filter(Boolean);

/** Keys the example declares that the env file lacks. Reads names only; a value never leaves this function. */
export function missingEnvKeys(exampleText, envText) {
  const present = new Set(envKeys(envText));

  return envKeys(exampleText).filter((key) => !present.has(key));
}

/** One result per `.env.example` in the repo: is its `.env` there, and does it declare every key? */
export function checkEnvFiles(root) {
  return listFiles(root)
    .filter((path) => /(^|\/)\.env\.example$/.test(path))
    .map((example) => {
      const env = example.replace(/\.example$/, '');

      if (!existsSync(join(root, env)))
        return { name: env, ok: false, detail: `missing; copy ${example} and fill it in` };

      const missing = missingEnvKeys(readFileSync(join(root, example), 'utf8'), readFileSync(join(root, env), 'utf8'));

      return {
        name: env,
        ok: missing.length === 0,
        detail: missing.length ? `lacks ${missing.join(', ')}` : 'present',
      };
    });
}

function version(command, args) {
  try {
    return /\d+\.\d+\.\d+/.exec(
      execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
    )?.[0];
  } catch {
    return undefined;
  }
}

/** Toolchain requirements come from the root package.json, so they cannot drift from it. */
export function checkToolchain(root, versions) {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const node = String(major(pkg.engines?.node) || 24);
  const pnpm = /^pnpm@([\d.]+)/.exec(pkg.packageManager ?? '')?.[1] ?? '11';

  return [
    checkVersion('node', versions.node, node),
    checkVersion('pnpm', versions.pnpm, pnpm),
    checkVersion('docker', versions.docker, '24'),
    checkVersion('docker compose', versions.compose, '2'),
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const strict = process.argv.includes('--strict');
  const show = (ok, name, detail) => console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name.padEnd(16)} ${detail}`);
  const required = [
    ...checkToolchain(root, {
      node: process.versions.node,
      pnpm: version('pnpm', ['--version']),
      docker: version('docker', ['--version']),
      compose: version('docker', ['compose', 'version']),
    }),
    ...checkEnvFiles(root),
    { name: 'node_modules', ok: existsSync(join(root, 'node_modules')), detail: 'run pnpm install if missing' },
  ];

  for (const { ok, name, detail } of required) show(ok, name, detail);

  const services = await checkServices();

  for (const { name, port, state, reason } of services) {
    const detail = {
      up: `up on :${port}`,
      down: `down; port ${port} is free`,
      blocked: `port ${port} is taken by something else (${reason})`,
    };

    console.log(`${state === 'up' ? 'ok  ' : state === 'down' ? 'down' : 'FAIL'}  ${name.padEnd(16)} ${detail[state]}`);
  }

  const failed = required.filter((r) => !r.ok).length + services.filter((s) => s.state === 'blocked').length;
  const down = services.filter((s) => s.state === 'down').length;

  if (down) console.log(`${down} service${down === 1 ? ' is' : 's are'} down: pnpm infra:up, then pnpm dev`);

  process.exit(failed || (strict && down) ? 1 : 0);
}
