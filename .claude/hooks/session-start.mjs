#!/usr/bin/env node
// SessionStart: a few lines of orientation - branch, local services, and which checks this checkout can run.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkServices } from '../../tools/lib/services.mjs';

const CHECKS = [
  ['typecheck', 'pnpm typecheck'],
  ['lint', 'pnpm lint'],
  ['test', 'pnpm test'],
  ['test:harness', 'pnpm test:harness'],
];

/** @returns {string} the orientation text; every input is plain data so this stays testable */
export function render({ branch, dirty, services, scripts, hasBiome, hooksPath, hasDeps }) {
  const lines = [
    `Zuesly · branch ${branch || 'unknown'} · ${dirty ? `${dirty} uncommitted file${dirty === 1 ? '' : 's'}` : 'clean tree'}`,
  ];
  const down = services.filter((s) => s.state !== 'up');

  lines.push(
    `Services: ${services.map((s) => `${s.name} ${s.state === 'up' ? 'up' : s.state === 'down' ? 'down' : `port ${s.port} taken`}`).join(' · ')}`,
  );

  if (down.length)
    lines.push(
      '  Start what is down: pnpm infra:up (postgres, redis), pnpm dev (api, web). Integration and browser proof need them.',
    );

  const available = CHECKS.filter(([script]) => script in scripts).map(([, command]) => command);

  lines.push(
    `Checks: ${[...available, 'node tools/structure-lint/structure-lint.mjs', 'node tools/harness-lint/harness-lint.mjs'].join(' · ')}`,
  );

  if (!hasDeps) lines.push('  node_modules is missing: run pnpm install before anything else.');
  else if (!hasBiome) lines.push('  Biome is not installed, so the post-edit hook runs structure-lint only.');
  if (hooksPath !== '.githooks') lines.push('  Git hooks are not installed: run node tools/setup-hooks.mjs once.');

  lines.push(
    'Before AI SDK code: read apps/api/node_modules/ai/docs (skill: ai-sdk-docs). Before calling work done: /verify.',
  );

  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR ?? fileURLToPath(new URL('../..', import.meta.url));
    const git = (...args) => {
      try {
        return execFileSync('git', ['-C', root, ...args], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        }).trim();
      } catch {
        return '';
      }
    };
    const pkg = existsSync(join(root, 'package.json'))
      ? JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
      : {};

    console.log(
      render({
        branch: git('branch', '--show-current'),
        dirty: git('status', '--porcelain').split('\n').filter(Boolean).length,
        services: await checkServices(undefined, 400),
        scripts: pkg.scripts ?? {},
        hasBiome: existsSync(join(root, 'node_modules', '.bin', 'biome')),
        hooksPath: git('config', 'core.hooksPath'),
        hasDeps: existsSync(join(root, 'node_modules')),
      }),
    );
  } catch {}

  process.exit(0);
}
