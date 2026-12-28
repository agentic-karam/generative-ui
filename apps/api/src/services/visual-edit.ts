import type { VisualEdit } from '@zuesly/contracts';
import { parse, serialize } from 'parse5';

type Node = {
  nodeName: string;
  tagName?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: Node[];
  value?: string;
  parentNode?: Node;
};

const isElement = (node: Node) => typeof node.tagName === 'string';

function find(root: Node, tag: string): Node | null {
  if (root.tagName === tag) return root;
  for (const child of root.childNodes ?? []) {
    const hit = find(child, tag);
    if (hit) return hit;
  }
  return null;
}

/** Follows element-only child indexes, the same walk `Element.children` gives the bridge in the browser. */
function resolve(body: Node, nodePath: number[]): Node | null {
  let node: Node | undefined = body;
  for (const index of nodePath) {
    node = (node?.childNodes ?? []).filter(isElement)[index];
    if (!node) return null;
  }
  return node;
}

function mergeStyle(existing: string, changes: Record<string, string>): string {
  const declarations = new Map<string, string>();
  for (const part of existing.split(';')) {
    const colon = part.indexOf(':');
    if (colon > 0) declarations.set(part.slice(0, colon).trim(), part.slice(colon + 1).trim());
  }
  for (const [name, value] of Object.entries(changes)) {
    if (value === '') declarations.delete(name);
    else declarations.set(name, value);
  }
  return [...declarations].map(([name, value]) => `${name}: ${value}`).join('; ');
}

/**
 * Writes visual edits into the HTML source. An edit whose element is not in
 * the source (the page's own script created it) is counted as skipped, never
 * guessed at.
 */
export function applyVisualEdits(
  html: string,
  edits: VisualEdit[],
): { html: string; applied: number; skipped: number } {
  const document = parse(html) as unknown as Node;
  const body = find(document, 'body');
  let applied = 0;

  for (const edit of edits) {
    const node = body && resolve(body, edit.nodePath);
    if (!node || node === body) continue;
    node.attrs ??= [];

    if (Object.keys(edit.styles).length > 0) {
      const style = node.attrs.find((a) => a.name === 'style');
      const merged = mergeStyle(style?.value ?? '', edit.styles);
      if (style) style.value = merged;
      else node.attrs.push({ name: 'style', value: merged });
    }
    if (edit.text !== undefined && !(node.childNodes ?? []).some(isElement)) {
      node.childNodes = [{ nodeName: '#text', value: edit.text, parentNode: node }];
    }
    applied += 1;
  }
  return { html: serialize(document as never), applied, skipped: edits.length - applied };
}
