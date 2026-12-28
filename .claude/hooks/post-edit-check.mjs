#!/usr/bin/env node
// PostToolUse (Edit, Write): run the fast checks on the file just written and hand failures straight back.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIOME_FILES = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|json|jsonc|css)$/;
const STRUCTURE_FILES = /^(apps|packages)\/.+\.(ts|tsx|mts)$/;
const MAX_LINES = 40;

/** Which checks apply to an edited file. @returns {{path: string, biome: boolean, structure: boolean} | undefined} */
export function plan({ tool_name, tool_input = {} }, root) {
  if (!['Edit', 'Write', 'MultiEdit'].includes(tool_name) || !tool_input.file_path) return undefined;

  const path = relative(root, resolve(root, tool_input.file_path)).split('\\').join('/');

  if (path.startsWith('..') || /(^|\/)(node_modules|\.next|dist)\//.test(path)) return undefined;

  const checks = { path, biome: BIOME_FILES.test(path), structure: STRUCTURE_FILES.test(path) };

  return checks.biome || checks.structure ? checks : undefined;
}

const tail = (text) => {
  const lines = text.trim().split('\n');

  return lines.length > MAX_LINES
    ? [...lines.slice(0, MAX_LINES), `... ${lines.length - MAX_LINES} more lines`].join('\n')
    : lines.join('\n');
};

/** Runs the planned checks. @returns {string[]} one block of output per failing check */
export function run(checks, root) {
  const failures = [];
  const exec = (command, args) => spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 20_000 });
  const biome = join(root, 'node_modules', '.bin', 'biome');

  if (checks.biome && existsSync(biome)) {
    const result = exec(biome, ['check', '--colors=off', '--no-errors-on-unmatched', checks.path]);

    if (result.status)
      failures.push(
        `biome check ${checks.path}\n${tail(`${result.stdout}${result.stderr}`)}\nFix: pnpm exec biome check --write ${checks.path}`,
      );
  }
  if (checks.structure) {
    const result = exec(process.execPath, [join(root, 'tools/structure-lint/structure-lint.mjs'), checks.path]);

    if (result.status === 1) failures.push(`structure-lint ${checks.path}\n${tail(result.stderr)}`);
  }

  return failures;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    let raw = '';

    for await (const chunk of process.stdin) raw += chunk;

    const root = process.env.CLAUDE_PROJECT_DIR ?? fileURLToPath(new URL('../..', import.meta.url));
    const checks = plan(JSON.parse(raw), root);
    const failures = checks && existsSync(join(root, checks.path)) ? run(checks, root) : [];

    if (failures.length) {
      console.error(`${failures.join('\n\n')}\n\nFix these in the file before moving on; do not loosen the check.`);
      process.exit(2);
    }
  } catch {}

  process.exit(0);
}
