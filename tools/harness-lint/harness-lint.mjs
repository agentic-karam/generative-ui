#!/usr/bin/env node
// Keeps .claude/ consistent: hooks that settings calls exist, frontmatter is valid, rule globs match real files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { globToRegExp, listFiles } from '../lib/glob.mjs';

const markdownIn = (dir) => (existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.md')) : []);

/** Reads `key: value`, folded `key: >` blocks and `key:` followed by `- item` lists. Not a YAML parser. */
export function frontmatter(text) {
  if (!text.startsWith('---\n')) return undefined;

  const end = text.indexOf('\n---', 4);

  if (end === -1) return undefined;

  const fields = {};
  let key;

  for (const line of text.slice(4, end).split('\n')) {
    const field = /^([\w-]+):\s*(.*)$/.exec(line);
    const item = /^\s+-\s+(.*)$/.exec(line);

    if (field) {
      key = field[1];
      fields[key] = /^[>|][+-]?$/.test(field[2]) ? '' : field[2].replace(/^["']|["']$/g, '');
    } else if (item && key) {
      fields[key] = [...(Array.isArray(fields[key]) ? fields[key] : []), item[1].replace(/^["']|["']$/g, '')];
    } else if (key && /^\s+\S/.test(line) && !Array.isArray(fields[key])) {
      fields[key] = `${fields[key]} ${line.trim()}`.trim();
    }
  }

  return fields;
}

function lintDocs(claude, kind, required, problems, nameMustMatch) {
  for (const file of markdownIn(join(claude, kind))) {
    const fields = frontmatter(readFileSync(join(claude, kind, file), 'utf8'));

    if (!fields) {
      problems.push(`${kind}/${file}: no frontmatter`);
      continue;
    }
    for (const name of required) if (!fields[name]?.length) problems.push(`${kind}/${file}: missing ${name}`);

    if (nameMustMatch && fields.name && fields.name !== file.slice(0, -3)) {
      problems.push(`${kind}/${file}: name "${fields.name}" does not match the file name`);
    }
    for (const skill of String(fields.skills ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)) {
      if (!existsSync(join(claude, 'skills', skill, 'SKILL.md'))) {
        problems.push(`${kind}/${file}: skill "${skill}" does not exist`);
      }
    }
  }
}

function lintSkills(claude, problems) {
  const dir = join(claude, 'skills');

  for (const entry of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
    if (!entry.isDirectory()) continue;

    const file = join(dir, entry.name, 'SKILL.md');
    const fields = existsSync(file) ? frontmatter(readFileSync(file, 'utf8')) : undefined;

    if (!fields) problems.push(`skills/${entry.name}: SKILL.md with frontmatter is missing`);
    else {
      if (fields.name !== entry.name)
        problems.push(`skills/${entry.name}: name "${fields.name ?? ''}" does not match the folder`);
      if (!fields.description?.length) problems.push(`skills/${entry.name}: missing description`);
    }
  }
}

function lintRules(root, claude, config, problems) {
  const files = listFiles(root);

  for (const file of markdownIn(join(claude, 'rules'))) {
    const paths = frontmatter(readFileSync(join(claude, 'rules', file), 'utf8'))?.paths;

    if (!Array.isArray(paths) || !paths.length) {
      problems.push(`rules/${file}: missing a paths list`);
      continue;
    }
    for (const glob of paths) {
      const pattern = globToRegExp(glob);

      if (!files.some((path) => pattern.test(path)) && !config.allowEmptyGlobs.includes(glob)) {
        problems.push(
          `rules/${file}: "${glob}" matches no file; fix it, or list it under allowEmptyGlobs until the code exists`,
        );
      }
    }
  }
}

function lintSettings(claude, problems) {
  const file = join(claude, 'settings.json');

  if (!existsSync(file)) return problems.push('settings.json is missing');

  const text = readFileSync(file, 'utf8');

  try {
    JSON.parse(text);
  } catch (error) {
    return problems.push(`settings.json is not valid JSON: ${error.message}`);
  }

  const called = new Set([...text.matchAll(/\.claude\/hooks\/([\w.-]+)/g)].map((match) => match[1]));
  const hooksDir = join(claude, 'hooks');
  const present = existsSync(hooksDir) ? readdirSync(hooksDir) : [];

  for (const hook of called)
    if (!present.includes(hook)) problems.push(`settings.json calls hooks/${hook}, which does not exist`);
  for (const hook of present.filter(
    (name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs') && name !== 'run-hook.mjs',
  )) {
    if (!called.has(hook)) problems.push(`hooks/${hook} is not wired in settings.json`);
  }
  if (!present.some((name) => name.endsWith('.test.mjs'))) problems.push('hooks: no test file');

  return undefined;
}

function lintMemory(claude, problems) {
  const dir = join(claude, 'memory');
  const index = existsSync(join(dir, 'MEMORY.md')) ? readFileSync(join(dir, 'MEMORY.md'), 'utf8') : undefined;

  if (index === undefined) return problems.push('memory/MEMORY.md is missing');

  const linked = [...index.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\]\(([^)]+\.md)\)/g)].map((match) => match[1]);
  const files = markdownIn(dir).filter((file) => !['MEMORY.md', 'README.md'].includes(file));

  for (const file of linked)
    if (!files.includes(file)) problems.push(`memory/MEMORY.md links ${file}, which does not exist`);
  for (const file of files)
    if (!linked.includes(file)) problems.push(`memory/${file} is not in the MEMORY.md index, so nothing loads it`);

  return undefined;
}

/** @returns {string[]} problems */
export function lintHarness(root, config = { claudeMdMaxLines: 160, allowEmptyGlobs: [] }) {
  const problems = [];
  const claude = join(root, '.claude');

  lintSettings(claude, problems);
  lintDocs(claude, 'agents', ['name', 'description'], problems, true);
  lintDocs(claude, 'commands', ['description'], problems, false);
  lintSkills(claude, problems);
  lintRules(root, claude, config, problems);
  lintMemory(claude, problems);

  if (!existsSync(join(root, 'CLAUDE.md'))) problems.push('CLAUDE.md is missing');
  else {
    const lines = readFileSync(join(root, 'CLAUDE.md'), 'utf8').split('\n').length - 1;

    if (lines > config.claudeMdMaxLines)
      problems.push(`CLAUDE.md has ${lines} lines; the limit is ${config.claudeMdMaxLines}`);
  }

  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = JSON.parse(readFileSync(new URL('./harness-lint.config.json', import.meta.url), 'utf8'));
  const problems = lintHarness(fileURLToPath(new URL('../..', import.meta.url)), config);

  for (const problem of problems) console.error(`harness: ${problem}`);

  if (problems.length) process.exit(1);

  console.log('harness: settings, hooks, agents, commands, skills, rules and memory are consistent');
}
