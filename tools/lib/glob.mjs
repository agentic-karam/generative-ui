// Minimal glob matching over repo-relative posix paths: `**` (any depth), `*` (one segment), `?`, `{a,b}`.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = new Set(['node_modules', '.git', '.next', '.turbo', 'dist', 'build', 'coverage']);
const escapeRegExp = (text) => text.replace(/[.+^$()|[\]\\]/g, '\\$&');

export function globToRegExp(glob) {
  let out = '';

  for (let i = 0; i < glob.length; i++) {
    const char = glob[i];

    if (char === '*' && glob[i + 1] === '*') {
      i++;

      if (glob[i + 1] === '/') {
        i++;
        out += '(?:.*/)?';
      } else out += '.*';
    } else if (char === '*') out += '[^/]*';
    else if (char === '?') out += '[^/]';
    else if (char === '{' && glob.includes('}', i)) {
      const end = glob.indexOf('}', i);

      out += `(?:${glob
        .slice(i + 1, end)
        .split(',')
        .map(escapeRegExp)
        .join('|')})`;
      i = end;
    } else out += escapeRegExp(char);
  }

  return new RegExp(`^${out}$`);
}

export const matchesAny = (path, globs) => globs.some((glob) => globToRegExp(glob).test(path));

/** Every file under `root` as a repo-relative posix path, skipping installed and built output. */
export function listFiles(root, start = '') {
  let entries;

  try {
    entries = readdirSync(join(root, start), { withFileTypes: true });
  } catch {
    return [];
  }

  return entries.flatMap((entry) => {
    const path = start ? `${start}/${entry.name}` : entry.name;

    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : listFiles(root, path);

    return entry.isFile() ? [path] : [];
  });
}
