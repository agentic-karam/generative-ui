import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lintImports, place, resolveSpecifier } from './import-rules.mjs';
import { componentsIn, lintFile, lintRepo, loadConfig } from './structure-lint.mjs';

const config = loadConfig();
const rules = (path, text) => lintFile(path, text, config).map((v) => v.rule);
const lines = (count) => `${Array.from({ length: count }, (_, i) => `const v${i} = ${i};`).join('\n')}\n`;

test('a .tsx file over 150 lines fails; at the cap it passes; tests get a larger cap', () => {
  assert.deepEqual(rules('apps/web/src/features/chat/Thread.tsx', lines(150)), []);
  assert.deepEqual(rules('apps/web/src/features/chat/Thread.tsx', lines(151)), ['file-size']);
  assert.deepEqual(rules('apps/web/src/features/chat/Thread.test.tsx', lines(300)), []);
  assert.deepEqual(rules('apps/api/src/services/threads.ts', lines(301)), ['file-size']);
});

test('ignored and out-of-scope files are not linted', () => {
  assert.deepEqual(rules('apps/web/src/generated/client.ts', lines(900)), []);
  assert.deepEqual(rules('docs/notes.ts', lines(900)), []);
  assert.deepEqual(rules('apps/web/next-env.d.ts', lines(900)), []);
});

test('components are found by their top-level declaration, not by any capitalised name', () => {
  const text = [
    'const MAX_ITEMS = 5;',
    'const Context = createContext(null);',
    'export const schema = z.object({});',
    'export function Composer({ onSend }: Props) {',
    '  const Inner = useMemo(() => null, []);',
    '}',
    'const Row = memo(function Row() { return null; });',
    'export const Empty = () => <p>none</p>;',
    'export default async function Page() { return null; }',
  ].join('\n');

  assert.deepEqual(componentsIn(text), ['Composer', 'Row', 'Empty', 'Page']);
});

test('two components in one .tsx file fail; hooks and helpers beside one component pass', () => {
  const two = 'export function A() { return null; }\nfunction B() { return null; }\n';
  const one =
    'function useThing() { return 1; }\nconst format = (n: number) => String(n);\nexport function A() { return null; }\n';

  assert.deepEqual(rules('apps/web/src/features/chat/A.tsx', two), ['one-component']);
  assert.deepEqual(rules('apps/web/src/features/chat/A.tsx', one), []);
  assert.deepEqual(rules('apps/web/src/features/chat/A.test.tsx', two), []);
});

test('specifiers resolve to repo paths', () => {
  const from = 'apps/web/src/features/chat/ui/Composer.tsx';

  assert.deepEqual(resolveSpecifier(from, '../model/store'), { path: 'apps/web/src/features/chat/model/store' });
  assert.deepEqual(resolveSpecifier(from, '@/features/preview'), { path: 'apps/web/src/features/preview' });
  assert.deepEqual(resolveSpecifier(from, '@zuesly/contracts'), { path: 'packages/contracts' });
  assert.deepEqual(resolveSpecifier(from, 'react'), { bare: 'react' });
  assert.deepEqual(place(from), { pkg: 'web', area: 'feature', feature: 'chat', inner: 'ui/Composer' });
});

const importRules = (path, ...specifiers) =>
  lintImports(path, specifiers.map((s) => `import x from '${s}';`).join('\n')).map((v) => v.rule);

test('a feature reaches another feature only through its index', () => {
  const from = 'apps/web/src/features/chat/ui/Composer.tsx';

  assert.deepEqual(importRules(from, '@/features/preview/model/store'), ['feature-internals']);
  assert.deepEqual(importRules(from, '../../preview/ui/Frame'), ['feature-internals']);
  assert.deepEqual(importRules(from, '@/features/preview', '@/features/preview/index', '../model/store'), []);
  assert.deepEqual(importRules(from, '@/components/ui/button', '@zuesly/contracts', 'react'), []);
});

test('ui primitives import no feature, and nothing imports a route file', () => {
  assert.deepEqual(importRules('apps/web/src/components/ui/button.tsx', '@/features/chat'), ['ui-imports-feature']);
  assert.deepEqual(importRules('apps/web/src/features/chat/ui/A.tsx', '@/app/page'), ['imports-route']);
  assert.deepEqual(
    importRules('apps/web/src/app/page.tsx', '@/features/chat', '@/features/shell/sidebar', './layout'),
    [],
  );
});

test('apps share only through contracts, and contracts stays isomorphic', () => {
  assert.deepEqual(importRules('apps/web/src/lib/api.ts', '../../../api/src/routes/chat'), ['app-boundary']);
  assert.deepEqual(importRules('apps/web/src/lib/api.ts', '@zuesly/api/src/agent/tools'), ['app-boundary']);
  assert.deepEqual(importRules('apps/api/src/routes/chat.ts', '@zuesly/web'), ['app-boundary']);
  assert.deepEqual(importRules('apps/api/src/routes/chat.ts', '@zuesly/contracts', 'drizzle-orm', 'node:crypto'), []);
  assert.deepEqual(importRules('packages/contracts/src/dto.ts', 'react', 'node:crypto', '../../../apps/api/src/db'), [
    'contracts-pure',
    'contracts-pure',
    'contracts-pure',
  ]);
  assert.deepEqual(importRules('packages/contracts/src/dto.ts', 'zod', 'ai', './ids'), []);
  assert.deepEqual(importRules('apps/web/src/lib/db.ts', 'drizzle-orm/postgres-js'), ['web-no-datastore']);
});

test("a 'use client' file imports nothing server-only, and pages and layouts stay server components", () => {
  const client = "'use client';\nimport { cookies } from 'next/headers';\n";

  assert.deepEqual(rules('apps/web/src/features/chat/ui/A.tsx', client), ['client-imports-server']);
  assert.deepEqual(rules('apps/web/src/features/chat/server/load.ts', "import { cookies } from 'next/headers';\n"), []);
  assert.deepEqual(rules('apps/web/src/app/apps/[id]/page.tsx', "// entry\n'use client';\n"), ['route-is-server']);
  assert.deepEqual(rules('apps/web/src/app/error.tsx', "'use client';\n"), []);
});

test('imports inside comments are ignored and violations carry the line', () => {
  const text = "// import x from '@/features/preview/model/store';\n\nimport y from '@/features/preview/ui/Frame';\n";
  const [violation, ...rest] = lintImports('apps/web/src/features/chat/ui/A.tsx', text);

  assert.equal(rest.length, 0);
  assert.equal(violation.line, 3);
});

test('linting a repo skips paths that do not exist, and the CLI never crashes on the real tree', () => {
  assert.deepEqual(lintRepo('/nonexistent-root', ['apps/web/src/x.tsx'], config), []);
  assert.deepEqual(lintRepo('/nonexistent-root', [], config), []);

  const run = spawnSync('node', [fileURLToPath(new URL('./structure-lint.mjs', import.meta.url))], {
    encoding: 'utf8',
  });

  assert.ok([0, 1].includes(run.status), run.stderr);
  assert.match(run.stdout + run.stderr, /structure-lint: (clean|\d+ violation)/);
});
