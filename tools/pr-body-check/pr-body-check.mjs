#!/usr/bin/env node
// A pull request explains itself and shows its proof. Usage: pr-body-check.mjs <file> | - (stdin)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const SECTIONS = ['Why', 'What changed', 'Decisions', 'Verification', 'Risk'];
export const RUNGS = ['Typecheck and lint', 'Unit', 'Integration', 'Browser'];

function section(body, name) {
  const match = new RegExp(`^## ${name}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(body);

  return match ? match[1].replace(/<!--[\s\S]*?-->/g, '').trim() : undefined;
}

/** @returns {string[]} problems, empty when the description is complete */
export function checkBody(body) {
  const problems = [];

  for (const name of SECTIONS) {
    const text = section(body, name);

    if (text === undefined) problems.push(`"## ${name}" is missing`);
    else if (text === '') problems.push(`"## ${name}" is empty`);
  }

  const verification = section(body, 'Verification');

  for (const rung of verification ? RUNGS : []) {
    const line = verification.split('\n').find((l) => l.toLowerCase().includes(`${rung.toLowerCase()}:`));
    const value = line?.slice(line.toLowerCase().indexOf(`${rung.toLowerCase()}:`) + rung.length + 1).trim();

    if (line === undefined) problems.push(`Verification has no "${rung}:" line`);
    else if (!value)
      problems.push(`Verification "${rung}:" is blank; give the command and result, or "not owed: <reason>"`);
    else if (/^not owed:?\s*$/i.test(value)) problems.push(`Verification "${rung}:" says not owed without a reason`);
  }

  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const source = process.argv[2];

  if (!source) {
    console.error('usage: pr-body-check.mjs <file> | -');
    process.exit(2);
  }

  const problems = checkBody(readFileSync(source === '-' ? 0 : source, 'utf8'));

  for (const problem of problems) console.error(`pr-body: ${problem}`);

  if (problems.length) process.exit(1);

  console.log('pr-body: every section is filled in and every rung is answered');
}
