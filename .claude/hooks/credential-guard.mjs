#!/usr/bin/env node
// PreToolUse (Read, Edit, Write, Bash): an agent never reads, prints or writes a secret.
import { fileURLToPath } from 'node:url';
import { findSecretValue, SECRET_FILE } from '../../tools/lib/secret-patterns.mjs';
import { runHook } from './run-hook.mjs';

const PRINTS_SECRETS = [
  /(^|[;&|]\s*)(printenv|env|export\s+-p|set)\s*($|[|>;&])/,
  /\bprintenv\s+\w/,
  /\b(echo|printf)\b[^;&|]*\$\{?\w*(SECRET|TOKEN|KEY|PASSWORD|PASSWD|DATABASE_URL|REDIS_URL)\w*/i,
  /\bconsole\.log\(\s*process\.env\s*\)|\bJSON\.stringify\(\s*process\.env\b/,
  /\bdocker[\s-]compose\b.*\bconfig\b/,
  /\bdocker\b.*\b(exec|run)\b.*\b(env|printenv)\s*($|[|>;&])/,
  /\bdocker\s+inspect\b/,
  /\/proc\/[\w$]+\/environ\b/,
  /\b(gh\s+auth\s+token|gcloud\s+auth\s+print-\w+-token|aws\s+configure\s+get|vercel\s+env\s+pull)\b/,
];
const HELP = 'Give the owner the exact command to run themselves, and wait.';
// `--env-file` hands a file to a process without printing it, so it is the one allowed way to name one.
const withoutEnvFileFlags = (command) => command.replace(/--env-file(=|\s+)\S+/g, '');

export function decide({ tool_name, tool_input = {} }) {
  const path = tool_input.file_path ?? '';

  if (['Read', 'Edit', 'Write', 'MultiEdit'].includes(tool_name) && SECRET_FILE.test(path)) {
    return `${path} is an env file or credential store. ${HELP}`;
  }
  if (tool_name === 'Bash') {
    const command = tool_input.command ?? '';

    if (SECRET_FILE.test(withoutEnvFileFlags(command)))
      return `This command touches an env file or credential store. ${HELP}`;
    if (PRINTS_SECRETS.some((pattern) => pattern.test(command))) {
      return `This command would print secrets into the conversation. ${HELP}`;
    }
  }

  const edits = (tool_input.edits ?? []).map((edit) => edit.new_string ?? '').join('\n');
  const kind = findSecretValue(
    `${tool_input.content ?? ''}\n${tool_input.new_string ?? ''}\n${edits}\n${tool_input.command ?? ''}`,
  );

  return kind
    ? `This contains something shaped like ${kind}. Secrets are read from the environment, never written down.`
    : undefined;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await runHook(decide);
