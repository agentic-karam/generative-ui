#!/usr/bin/env node
// Conventional Commits. Usage: commit-lint.mjs --message-file <path> | <base>..<head>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const config = JSON.parse(readFileSync(new URL('./commit-lint.config.json', import.meta.url), 'utf8'));
const HEADER = /^([a-z]+)(?:\(([^)]*)\))?(!)?: (.*)$/;
const MADE_BY_GIT = /^(Merge |Revert "|fixup! |squash! |amend! )/;

/** @returns {string[]} problems, empty when the subject is fine */
export function lintSubject(subject, { types, scopes, maxSubjectLength } = config) {
  if (MADE_BY_GIT.test(subject)) return [];

  const match = HEADER.exec(subject);

  if (!match) return [`not a Conventional Commit: "${subject}". Write type(scope): subject`];

  const [, type, scope, , text] = match;
  const problems = [];

  if (!types.includes(type)) problems.push(`unknown type "${type}"; use one of ${types.join(', ')}`);
  if (scope !== undefined && !scopes.includes(scope)) {
    problems.push(`unknown scope "${scope}"; use one of ${scopes.join(', ')}, or none`);
  }
  if (!text.trim()) problems.push('the subject is empty');
  if (/^[A-Z][a-z]/.test(text)) problems.push('the subject starts lower-case and is imperative ("add", not "Added")');
  if (text.endsWith('.')) problems.push('the subject has no trailing full stop');
  if (subject.length > maxSubjectLength) {
    problems.push(`the header is ${subject.length} characters; the limit is ${maxSubjectLength}`);
  }

  return problems;
}

/** The first line of a commit message file that is not a comment. */
export const subjectOf = (message) => message.split('\n').find((line) => !line.startsWith('#')) ?? '';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [arg, value] = process.argv.slice(2);

  if (!arg || (arg === '--message-file' && !value)) {
    console.error('usage: commit-lint.mjs --message-file <path> | <base>..<head>');
    process.exit(2);
  }

  const commits =
    arg === '--message-file'
      ? [{ id: 'this commit', subject: subjectOf(readFileSync(value, 'utf8')) }]
      : execFileSync('git', ['log', '--format=%h%x09%s', arg], { encoding: 'utf8' })
          .split('\n')
          .filter(Boolean)
          .map((line) => ({ id: line.slice(0, line.indexOf('\t')), subject: line.slice(line.indexOf('\t') + 1) }));

  let failed = 0;

  for (const { id, subject } of commits) {
    for (const problem of lintSubject(subject)) {
      console.error(`commit-lint: ${id}: ${problem}`);
      failed++;
    }
  }

  if (failed) process.exit(1);

  console.log(`commit-lint: ${commits.length} commit${commits.length === 1 ? '' : 's'} ok`);
}
