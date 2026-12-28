#!/usr/bin/env node
// File-size caps, one component per .tsx file, and import boundaries. Usage: structure-lint.mjs [file ...]
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles, matchesAny } from '../lib/glob.mjs';
import { lintImports } from './import-rules.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const FUNCTION_COMPONENT = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Z]\w*)\s*[(<]/;
const CONST_COMPONENT =
  /^(?:export\s+)?const\s+([A-Z]\w*)\s*(?::[^=]+)?=\s*(?:(?:React\.)?(?:memo|forwardRef)\b|(?:async\s*)?(?:\(|function\b)|[a-z_]\w*\s*=>)/;

export const loadConfig = () => JSON.parse(readFileSync(join(HERE, 'structure-lint.config.json'), 'utf8'));

/** Names of top-level declarations that look like React components. */
export function componentsIn(text) {
  return text
    .split('\n')
    .map((line) => (FUNCTION_COMPONENT.exec(line) ?? CONST_COMPONENT.exec(line))?.[1])
    .filter(Boolean);
}

/** @returns {{rule: string, path: string, line: number, message: string}[]} */
export function lintFile(path, text, config) {
  if (!matchesAny(path, config.include) || matchesAny(path, config.ignore ?? [])) return [];

  const out = [];
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  const cap = config.sizeCaps.find(({ glob }) => matchesAny(path, [glob]));

  if (cap && lines > cap.max) {
    out.push({
      rule: 'file-size',
      path,
      line: cap.max + 1,
      message: `${lines} lines; the cap for ${cap.glob} is ${cap.max}. Extract a component, a hook or a module.`,
    });
  }

  const { glob, exclude = [] } = config.oneComponent ?? {};

  if (glob && matchesAny(path, [glob]) && !matchesAny(path, exclude)) {
    const components = componentsIn(text);

    if (components.length > 1) {
      out.push({
        rule: 'one-component',
        path,
        line: 1,
        message: `${components.length} components in one file (${components.join(', ')}); give each its own file`,
      });
    }
  }

  return [...out, ...lintImports(path, text)];
}

/** Lints the given repo-relative paths, or every source file when none are given. Missing files are skipped. */
export function lintRepo(root, paths, config = loadConfig()) {
  const targets = paths?.length ? paths : listFiles(root, 'apps').concat(listFiles(root, 'packages'));

  return targets.flatMap((path) => {
    const file = join(root, path);

    return existsSync(file) ? lintFile(path, readFileSync(file, 'utf8'), config) : [];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(HERE, '..', '..');
  const args = process.argv.slice(2).map((arg) =>
    relative(root, isAbsolute(arg) ? arg : join(process.cwd(), arg))
      .split(sep)
      .join('/'),
  );
  const violations = lintRepo(root, args);

  for (const v of violations) console.error(`${v.path}:${v.line}: ${v.message} [${v.rule}]`);

  if (violations.length) {
    console.error(`structure-lint: ${violations.length} violation${violations.length === 1 ? '' : 's'}`);
    process.exit(1);
  }

  console.log('structure-lint: clean');
}
