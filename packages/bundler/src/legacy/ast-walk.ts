import type { AnyNode } from 'acorn';

function isNode(value: object): value is AnyNode {
  return typeof Reflect.get(value, 'type') === 'string';
}

/** Calls `visit` on every node of an acorn tree, each parent before its children. */
export function walkTree(tree: unknown, visit: (node: AnyNode) => void): void {
  if (tree === null || typeof tree !== 'object') {
    return;
  }
  if (Array.isArray(tree)) {
    for (const child of tree) {
      walkTree(child, visit);
    }
    return;
  }
  if (isNode(tree)) {
    visit(tree);
  }
  for (const [key, value] of Object.entries(tree)) {
    if (key !== 'type') {
      walkTree(value, visit);
    }
  }
}
