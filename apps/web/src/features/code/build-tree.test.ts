import { expect, it } from 'vitest';
import { buildTree } from './build-tree';

it('nests paths, folders first, names sorted', () => {
  const tree = buildTree(['styles.css', 'assets/logo.svg', 'index.html', 'assets/img/a.svg']);
  expect(tree.map((node) => node.name)).toEqual(['assets', 'index.html', 'styles.css']);
  expect(tree[0]?.children.map((node) => node.path)).toEqual(['assets/img', 'assets/logo.svg']);
});
