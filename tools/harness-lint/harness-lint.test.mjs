import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { frontmatter, lintHarness } from './harness-lint.mjs';

const hook = (name) => ({ type: 'command', command: `node "$CLAUDE_PROJECT_DIR/.claude/hooks/${name}"` });
const good = {
  'CLAUDE.md': '# Zuesly\n',
  '.claude/settings.json': JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [hook('guard.mjs')] }] } }),
  '.claude/hooks/guard.mjs': '',
  '.claude/hooks/run-hook.mjs': '',
  '.claude/hooks/hooks.test.mjs': '',
  '.claude/agents/architect.md': '---\nname: architect\ndescription: Reviews designs.\ntools: Read\n---\nbody\n',
  '.claude/commands/plan.md': '---\ndescription: Plan a change\n---\nbody\n',
  '.claude/skills/verify-change/SKILL.md':
    '---\nname: verify-change\ndescription: >\n  Prove a change works.\n  Use before calling it done.\n---\nbody\n',
  '.claude/rules/react.md': '---\npaths:\n  - "apps/web/**/*.tsx"\n---\nrule\n',
  '.claude/memory/MEMORY.md': '# Memory index\n\n- [Ports](ports.md) - api on 4210\n',
  '.claude/memory/README.md': 'how memory works',
  '.claude/memory/ports.md': 'api on 4210',
  'apps/web/src/app/page.tsx': '',
};

function repo(overrides = {}) {
  const root = mkdtempSync(join(tmpdir(), 'harness-'));

  for (const [path, body] of Object.entries({ ...good, ...overrides })) {
    if (body === null) continue;

    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }

  return root;
}

const only = (overrides, config) => lintHarness(repo(overrides), config);

test('a consistent harness has no problems', () => {
  assert.deepEqual(only(), []);
});

test('frontmatter reads scalars, folded blocks and lists', () => {
  const fields = frontmatter('---\nname: x\ndescription: >\n  one\n  two\npaths:\n  - "a/**"\n  - b/*.ts\n---\nbody');

  assert.deepEqual(fields, { name: 'x', description: 'one two', paths: ['a/**', 'b/*.ts'] });
  assert.equal(frontmatter('no frontmatter here'), undefined);
});

test('settings must call hooks that exist, and every hook must be wired and tested', () => {
  assert.match(only({ '.claude/hooks/guard.mjs': null })[0], /calls hooks\/guard\.mjs, which does not exist/);
  assert.match(only({ '.claude/hooks/orphan.mjs': '' })[0], /orphan\.mjs is not wired/);
  assert.match(only({ '.claude/hooks/hooks.test.mjs': null })[0], /no test file/);
  assert.match(only({ '.claude/settings.json': '{ nope' })[0], /not valid JSON/);
});

test('agents, commands and skills need their frontmatter, and names match their files', () => {
  assert.match(
    only({ '.claude/agents/architect.md': '---\nname: architect\n---\n' })[0],
    /agents\/architect\.md: missing description/,
  );
  assert.match(
    only({ '.claude/agents/architect.md': '---\nname: planner\ndescription: d\n---\n' })[0],
    /does not match the file name/,
  );
  assert.match(only({ '.claude/commands/plan.md': 'just text' })[0], /commands\/plan\.md: no frontmatter/);
  assert.match(
    only({
      '.claude/agents/architect.md': '---\nname: architect\ndescription: d\nskills: verify-change, nope\n---\n',
    })[0],
    /skill "nope" does not exist/,
  );
  assert.match(
    only({ '.claude/skills/verify-change/SKILL.md': '---\nname: verify\ndescription: d\n---\n' })[0],
    /does not match the folder/,
  );
  assert.match(
    only({ '.claude/skills/empty/notes.txt': 'x' })[0],
    /skills\/empty: SKILL\.md with frontmatter is missing/,
  );
});

test('a rule glob must match a file unless it is listed as allowed-empty', () => {
  const rule = { '.claude/rules/api.md': '---\npaths:\n  - "apps/api/src/**/*.ts"\n---\nrule\n' };

  assert.match(only(rule)[0], /"apps\/api\/src\/\*\*\/\*\.ts" matches no file/);
  assert.deepEqual(only(rule, { claudeMdMaxLines: 160, allowEmptyGlobs: ['apps/api/src/**/*.ts'] }), []);
  assert.match(only({ '.claude/rules/react.md': 'no frontmatter' })[0], /missing a paths list/);
});

test('the memory index and the memory files must agree, and CLAUDE.md stays short', () => {
  assert.match(only({ '.claude/memory/ports.md': null })[0], /links ports\.md, which does not exist/);
  assert.match(only({ '.claude/memory/stray.md': 'x' })[0], /stray\.md is not in the MEMORY\.md index/);
  assert.deepEqual(
    only({ '.claude/memory/MEMORY.md': '<!-- format: [Title](slug.md) -->\n- [Ports](ports.md)\n' }),
    [],
  );
  assert.match(only({ 'CLAUDE.md': 'line\n'.repeat(161) })[0], /161 lines; the limit is 160/);

  const root = repo();

  rmSync(join(root, 'CLAUDE.md'));
  assert.deepEqual(lintHarness(root), ['CLAUDE.md is missing']);
});
