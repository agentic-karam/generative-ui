#!/usr/bin/env node
// Refuses a commit that stages an env file, build output, or a credential-shaped value. Usage: secret-scan.mjs --staged
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findSecretValue, SECRET_FILE } from '../lib/secret-patterns.mjs';

const NOT_FOR_GIT = /(^|\/)(node_modules|\.next|\.turbo|dist|coverage)\//;

/** @param {{path: string, added: string}[]} files staged paths with the lines each adds @returns {string[]} */
export function scan(files) {
  return files.flatMap(({ path, added }) => {
    if (NOT_FOR_GIT.test(path)) return [`${path}: build output or installed packages are not committed`];
    if (SECRET_FILE.test(path)) return [`${path}: an env file or key file is not committed; unstage it`];

    const kind = findSecretValue(added);

    return kind ? [`${path}: adds something shaped like ${kind}; load it from the environment instead`] : [];
  });
}

/** Splits `git diff --cached -U0` into one entry per file holding only its added lines. */
export function addedLines(diff) {
  const files = [];

  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) files.push({ path: line.slice(4).replace(/^b\//, ''), added: '' });
    else if (line.startsWith('+') && files.length) files.at(-1).added += `${line.slice(1)}\n`;
  }

  return files.filter(({ path }) => path !== '/dev/null');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const staged = git('diff', '--cached', '--name-only', '--diff-filter=ACMR').split('\n').filter(Boolean);
  const added = addedLines(git('diff', '--cached', '-U0', '--no-color', '--diff-filter=ACMR'));
  const problems = scan(staged.map((path) => ({ path, added: added.find((f) => f.path === path)?.added ?? '' })));

  for (const problem of problems) console.error(`secret-scan: ${problem}`);

  if (problems.length) process.exit(1);

  console.log(`secret-scan: ${staged.length} staged file${staged.length === 1 ? '' : 's'} clean`);
}
