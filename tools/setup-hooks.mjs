#!/usr/bin/env node
// Once per checkout: point git at .githooks, and point Claude Code's auto memory at the committed .claude/memory.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

if (!existsSync(join(root, '.git'))) {
  console.log('setup-hooks: not a git checkout, nothing to do');
  process.exit(0);
}

execFileSync('git', ['-C', root, 'config', 'core.hooksPath', '.githooks']);
console.log('setup-hooks: core.hooksPath = .githooks');

// The setting takes an absolute path, so it lives in the git-ignored local settings rather than the committed ones.
const local = join(root, '.claude', 'settings.local.json');
const settings = existsSync(local) ? JSON.parse(readFileSync(local, 'utf8')) : {};
const memory = join(root, '.claude', 'memory');

if (settings.autoMemoryDirectory !== memory) {
  writeFileSync(local, `${JSON.stringify({ ...settings, autoMemoryDirectory: memory }, null, 2)}\n`);
  console.log('setup-hooks: auto memory -> .claude/memory (written to .claude/settings.local.json)');
}
