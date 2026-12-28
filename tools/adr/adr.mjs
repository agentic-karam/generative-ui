#!/usr/bin/env node
// Architecture decision records under docs/adr. Usage: adr.mjs new "<title>" | list | check
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const STATUS = /^Status: (.+)$/m;
const KNOWN = /^(Proposed|Accepted|Rejected|Deprecated|Superseded by \d{4})$/;
const TEMPLATE = (number, title, date) => `# ${number}. ${title}

Status: Proposed
Date: ${date}

## Context

<!-- The facts that force a decision: constraints, measurements, what breaks today. -->

## Decision

<!-- What we will do, as numbered statements someone could check the code against. -->

## Options considered

<!-- Only the alternatives a reviewer would ask about, each with the specific reason it lost. -->

## Consequences

<!-- What gets easier, what gets harder, what must now stay true, and when to revisit. -->
`;

const adrDir = (root) => join(root, 'docs', 'adr');
const adrFiles = (root) =>
  existsSync(adrDir(root))
    ? readdirSync(adrDir(root))
        .filter((file) => /^\d{4}-.+\.md$/.test(file))
        .sort()
    : [];

/** @returns {{number: string, status: string, title: string, file: string}[]} */
export function listAdrs(root) {
  return adrFiles(root).map((file) => {
    const body = readFileSync(join(adrDir(root), file), 'utf8');

    return {
      number: file.slice(0, 4),
      status: STATUS.exec(body)?.[1] ?? 'none',
      title: /^# \d{4}\. (.+)$/m.exec(body)?.[1] ?? file.slice(5, -3),
      file,
    };
  });
}

/** Creates the next record, and docs/adr itself the first time. @returns {string} the new file name */
export function newAdr(root, title, date) {
  const last = adrFiles(root).at(-1);
  const number = String(last ? Number(last.slice(0, 4)) + 1 : 1).padStart(4, '0');
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  if (!slug) throw new Error('an ADR needs a title');

  mkdirSync(adrDir(root), { recursive: true });
  writeFileSync(join(adrDir(root), `${number}-${slug}.md`), TEMPLATE(number, title, date), { flag: 'wx' });

  return `${number}-${slug}.md`;
}

/** @returns {string[]} problems with numbering, headings and statuses */
export function checkAdrs(root) {
  const problems = [];

  listAdrs(root).forEach(({ number, status, file }, index) => {
    const expected = String(index + 1).padStart(4, '0');
    const body = readFileSync(join(adrDir(root), file), 'utf8');

    if (number !== expected) problems.push(`${file}: expected number ${expected}; numbers are contiguous from 0001`);
    if (!body.startsWith(`# ${number}. `)) problems.push(`${file}: the first line must be "# ${number}. <title>"`);
    if (!KNOWN.test(status)) problems.push(`${file}: unknown status "${status}"`);

    const superseder = /^Superseded by (\d{4})$/.exec(status)?.[1];

    if (superseder && !adrFiles(root).some((f) => f.startsWith(superseder))) {
      problems.push(`${file}: superseded by ${superseder}, which does not exist`);
    }
  });

  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  const [command, title] = process.argv.slice(2);

  if (command === 'new' && title) {
    console.log(`docs/adr/${newAdr(root, title, new Date().toISOString().slice(0, 10))}`);
  } else if (command === 'list') {
    const adrs = listAdrs(root);

    for (const { number, status, title: name } of adrs) console.log(`${number}  ${status.padEnd(18)}  ${name}`);

    if (!adrs.length) console.log('adr: no records yet; create one with: adr.mjs new "<title>"');
  } else if (command === 'check') {
    const problems = checkAdrs(root);

    for (const problem of problems) console.error(`adr: ${problem}`);

    if (problems.length) process.exit(1);

    console.log(`adr: ${adrFiles(root).length} records consistent`);
  } else {
    console.error('usage: adr.mjs new "<title>" | list | check');
    process.exit(2);
  }
}
