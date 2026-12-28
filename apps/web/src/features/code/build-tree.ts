export type TreeNode = { name: string; path: string; children: TreeNode[] };

/** Flat `a/b/c.css` paths as a nested tree, folders before files, each level sorted by name. */
export function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [] };
  for (const path of paths) {
    let node = root;
    const segments = path.split('/');
    segments.forEach((name, depth) => {
      const childPath = segments.slice(0, depth + 1).join('/');
      let child = node.children.find((candidate) => candidate.name === name);
      if (!child) {
        child = { name, path: childPath, children: [] };
        node.children.push(child);
      }
      node = child;
    });
  }
  const sort = (nodes: TreeNode[]): TreeNode[] =>
    nodes
      .map((node) => ({ ...node, children: sort(node.children) }))
      .sort((a, b) => Number(b.children.length > 0) - Number(a.children.length > 0) || a.name.localeCompare(b.name));
  return sort(root.children);
}
