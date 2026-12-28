#!/usr/bin/env node
// PreToolUse (Edit, Write, Bash): generated files, the lockfile and committed migrations are not hand-edited.
import { execFileSync } from 'node:child_process';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runHook } from './run-hook.mjs';

const GENERATED =
  /(^|\/)(generated\/|\.next\/|dist\/|node_modules\/|next-env\.d\.ts$|[^/]+\.gen\.tsx?$|drizzle\/meta\/)/;
const LOCKFILE = /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/;
const MIGRATION = /(^|\/)(drizzle|migrations)\/[^/]+\.sql$/;
const WRITES =
  /(^|[;&|]\s*)(sed\s+(-\w+\s+)*-i|perl\s+-\w*i|mv|cp|rm|tee|truncate|git\s+(checkout|restore|rm|mv))\b|>{1,2}\s*\S/;
const PATH_WORD = /[\w@./-]+/g;

function gitTracks(root) {
  return (path) => {
    try {
      execFileSync('git', ['-C', root, 'ls-files', '--error-unmatch', path], { stdio: 'ignore' });

      return true;
    } catch {
      return false;
    }
  };
}

/** @returns {string | undefined} why this repo-relative path may not be written by hand */
export function problemWith(path, isTracked) {
  if (LOCKFILE.test(path)) return `${path} is written by pnpm. Change package.json and run pnpm install.`;
  if (GENERATED.test(path)) return `${path} is generated. Change its source and regenerate it.`;
  if (MIGRATION.test(path) && isTracked(path)) {
    return `${path} is a committed migration and may already be applied. Add a new migration with pnpm --filter @zuesly/api db:generate.`;
  }

  return undefined;
}

export function decide(
  { tool_name, tool_input = {}, cwd },
  root = process.env.CLAUDE_PROJECT_DIR ?? cwd ?? process.cwd(),
  isTracked = gitTracks(root),
) {
  const toRepoPath = (path) => relative(root, resolve(root, path)).split('\\').join('/');

  if (['Edit', 'Write', 'MultiEdit'].includes(tool_name))
    return problemWith(toRepoPath(tool_input.file_path ?? ''), isTracked);
  if (tool_name !== 'Bash') return undefined;

  const command = tool_input.command ?? '';

  if (!WRITES.test(command)) return undefined;

  // Deleting build output and installed packages is routine; only the lockfile and migrations matter to a shell write.
  for (const word of command.match(PATH_WORD) ?? []) {
    const path = toRepoPath(word);
    const problem = LOCKFILE.test(path) || MIGRATION.test(path) ? problemWith(path, isTracked) : undefined;

    if (problem) return problem;
  }

  return undefined;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runHook(decide);
