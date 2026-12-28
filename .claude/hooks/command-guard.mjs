#!/usr/bin/env node
// PreToolUse (Bash): refuse commands that destroy work or data, rewrite shared history, or skip the checks.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runHook } from './run-hook.mjs';

const FORCE = /(?:^|\s)(?:--force(?:-with-lease)?(?:=\S+)?|-[a-zA-Z]*f[a-zA-Z]*)(?=\s|$)/;
const RULES = [
  [
    /\bgit\s+add\s+(-A\b|--all\b|\.(\s|$))/,
    'Stage files by path, so build output and stray files stay out of the commit.',
  ],
  [
    /--no-verify\b|\bHUSKY=0\b|\bgit\s+config\b.*core\.hooksPath/,
    'Do not skip or re-point the git hooks. Fix what they report.',
  ],
  [
    /\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f|checkout\s+(--\s|\.(\s|$))|restore\s+(?!--staged)\S)/,
    'This discards uncommitted work. Commit or stash first, or ask the owner.',
  ],
  [
    /\bgit\s+(filter-branch|filter-repo|reflog\s+expire|gc\s+.*--prune=now)\b/,
    'This rewrites or drops history. Ask the owner.',
  ],
  [
    /\bdocker\s+(volume\s+(prune|rm)|system\s+prune)\b|\bdocker[\s-]compose\b.*\bdown\b.*(\s-v\b|--volumes\b)/,
    'This deletes the local database volume. Ask the owner; `docker compose down` alone keeps the data.',
  ],
  [
    /\b(drop\s+(database|schema|table)|truncate\s+(table\s+)?\w)/i,
    'Destructive SQL is not run from a session. Write a migration, or ask the owner.',
  ],
  [
    /\bredis-cli\b.*\b(flushall|flushdb)\b/i,
    'Flushing Redis drops every live stream and rate-limit counter. Delete the keys you created, by name.',
  ],
  [
    /\bdrizzle-kit\s+(drop|push\b.*--force)\b/,
    'Change the schema with a generated migration (`pnpm --filter @zuesly/api db:generate`), never a forced push.',
  ],
  [
    /\b(curl|wget)\b[^|;&]*\|\s*(sudo\s+)?(ba|z)?sh\b/,
    'Do not pipe a download into a shell. Save it, read it, then run it.',
  ],
  [/\b(pnpm|npm|yarn)\s+publish\b/, 'Nothing here is published from a session.'],
  [/\bchmod\s+(-R\s+)?777\b/, 'World-writable permissions are never the fix.'],
];

/** Words after `git push` that name a remote or ref, with options removed. */
function pushRefs(command) {
  const push = /\bgit\s+push\b([^;&|]*)/.exec(command);

  return push ? push[1].split(/\s+/).filter((word) => word && !word.startsWith('-')) : undefined;
}

function pushProblem(command) {
  const refs = pushRefs(command);

  if (!refs) return undefined;

  const forced = FORCE.test(command) || refs.some((ref) => ref.startsWith('+'));
  const toMain = refs.some((ref) => /^\+?(?:[^:]*:)?(?:refs\/heads\/)?(main|master)$/.test(ref));

  if (forced && toMain) return 'Force-pushing main rewrites shared history. Ask the owner.';
  if (forced && refs.length < 2)
    return 'Name the remote and the feature branch on a forced push, and use --force-with-lease.';
  if (toMain && (/\s(--delete|-d)\s/.test(command) || refs.some((ref) => ref.startsWith(':')))) {
    return 'Deleting main is not done from a session.';
  }

  return undefined;
}

/** Recursive deletes must stay inside the project (or the system temp dir) and may not take the project itself. */
function deleteProblem(command, projectDir) {
  for (const [, rest] of command.matchAll(/\brm\s+((?:-[a-zA-Z-]+\s+)*-[a-zA-Z]*[rR][a-zA-Z]*(?:\s+[^;&|]*)?)/g)) {
    for (const raw of rest.split(/\s+/).filter((word) => word && !word.startsWith('-'))) {
      const target = raw.replace(/^['"]|['"]$/g, '');

      if (/^(~|\$HOME|\$\{HOME\})/.test(target))
        return `Refusing a recursive delete under the home directory (${target}).`;
      if (/^(\.|\.\/|\*|\.\/\*|\.git\/?)$/.test(target))
        return `Refusing a recursive delete of the project itself (${target}).`;
      if (/^\$/.test(target)) return `Refusing a recursive delete of an unexpanded variable (${target}).`;

      const absolute = resolve(projectDir, target);
      const inside = absolute.startsWith(`${projectDir}/`) || /^\/(tmp|var\/tmp)\/./.test(absolute);

      if (!inside) return `Refusing a recursive delete outside the project (${target}).`;
    }
  }

  return undefined;
}

export function decide(
  { tool_name, tool_input, cwd },
  projectDir = process.env.CLAUDE_PROJECT_DIR ?? cwd ?? process.cwd(),
) {
  if (tool_name !== 'Bash') return undefined;

  const command = tool_input?.command ?? '';

  return (
    RULES.find(([pattern]) => pattern.test(command))?.[1] ??
    pushProblem(command) ??
    deleteProblem(command, resolve(projectDir))
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runHook(decide);
