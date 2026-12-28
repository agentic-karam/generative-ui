// Import boundaries: features, ui primitives, route files, the two apps and the contracts package.
// shortcut: specifiers are found with a regular expression, not a parser; upgrade if imports get built dynamically.
import { posix } from 'node:path';

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"\n]+)['"]/g;
const USE_CLIENT = /^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/|\s)*['"]use client['"]/;
const SERVER_ONLY = /^(server-only|next\/headers|node:.+|fs|child_process)$/;
const DATASTORE = /^(drizzle-orm|ioredis|postgres|pg|resumable-stream)(\/|$)/;
const NOT_FOR_CONTRACTS = /^(react|react-dom|next|hono|drizzle-orm|ioredis|postgres|node:.+)(\/|$)/;

const blank = (text) => text.replace(/[^\n]/g, ' ');
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*/g, blank);

/** "apps/web/src/features/chat/ui/Composer.tsx" -> { pkg: 'web', area: 'feature', feature: 'chat', inner: 'ui/Composer' } */
export function place(path) {
  const [group, pkg, ...rest] = path.split('/');

  if (group === 'packages') return { pkg };
  if (group !== 'apps') return {};
  if (pkg !== 'web' || rest[0] !== 'src') return { pkg };
  if (rest[1] === 'features' && rest[2]) {
    return {
      pkg,
      area: 'feature',
      feature: rest[2],
      inner: rest
        .slice(3)
        .join('/')
        .replace(/\.\w+$/, ''),
    };
  }
  if (rest[1] === 'components' && rest[2] === 'ui') return { pkg, area: 'ui' };
  if (rest[1] === 'app') return { pkg, area: 'route' };

  return { pkg, area: 'shared' };
}

/** Where a specifier points: a repo path for relative, `@/` and workspace imports, else the bare package name. */
export function resolveSpecifier(from, specifier) {
  if (specifier.startsWith('.')) return { path: posix.normalize(posix.join(posix.dirname(from), specifier)) };

  const [group, app] = from.split('/');

  if (specifier.startsWith('@/') && group === 'apps') return { path: `apps/${app}/src/${specifier.slice(2)}` };

  const workspace = /^@zuesly\/([\w-]+)(\/.*)?$/.exec(specifier);

  if (workspace?.[1] === 'contracts') return { path: `packages/contracts${workspace[2] ?? ''}` };
  if (workspace) return { path: `apps/${workspace[1]}${workspace[2] ?? ''}`, workspace: workspace[1] };

  return { bare: specifier };
}

function check(from, target, isClient) {
  if (target.bare) {
    if (from.pkg === 'contracts' && NOT_FOR_CONTRACTS.test(target.bare)) {
      return ['contracts-pure', 'contracts runs in the browser and on the server: schemas and types only'];
    }
    if (from.pkg === 'web' && DATASTORE.test(target.bare)) {
      return ['web-no-datastore', 'the web app reaches data through the api, never a database or Redis client'];
    }
    if (isClient && SERVER_ONLY.test(target.bare)) {
      return ['client-imports-server', "a 'use client' file may not import server-only modules"];
    }

    return undefined;
  }

  const to = place(target.path);

  if (!to.pkg) return undefined;
  if (to.pkg !== from.pkg) {
    if (to.pkg === 'contracts') return undefined;
    if (from.pkg === 'contracts') return ['contracts-pure', 'contracts may not import an app'];

    return ['app-boundary', `${from.pkg} may not import ${to.pkg}; share through @zuesly/contracts`];
  }
  if (from.pkg !== 'web') return undefined;
  if (to.area === 'route' && from.area !== 'route') {
    return ['imports-route', 'route files under app/ are leaves: nothing imports them'];
  }
  if (to.area === 'feature' && from.area === 'ui') {
    return ['ui-imports-feature', 'components/ui holds primitives and imports no feature'];
  }
  if (to.area === 'feature' && from.area === 'feature' && to.feature !== from.feature && !/^(index)?$/.test(to.inner)) {
    const door = `@/features/${to.feature}`;

    return ['feature-internals', `import another feature only through its index (${door})`];
  }

  return undefined;
}

/** @returns {{rule: string, path: string, line: number, message: string}[]} */
export function lintImports(path, text) {
  const from = place(path);

  if (!from.pkg) return [];

  const out = [];
  const isClient = USE_CLIENT.test(text);
  const code = stripComments(text);

  if (isClient && /^apps\/web\/src\/app\/(.*\/)?(page|layout)\.tsx$/.test(path)) {
    out.push({
      rule: 'route-is-server',
      path,
      line: 1,
      message:
        "page and layout files stay server components; move the interactive part into a feature's client component",
    });
  }

  for (const match of code.matchAll(IMPORT)) {
    const found = check(from, resolveSpecifier(path, match[1]), isClient);

    if (!found) continue;

    const line = code.slice(0, match.index).split('\n').length;

    out.push({ rule: found[0], path, line, message: `${found[1]} (${match[1]})` });
  }

  return out;
}
