type Read = (...args: readonly unknown[]) => Promise<unknown>;

export const isNamespace = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const isRead = (value: unknown): value is Read => typeof value === 'function';

export function readAt(tree: object, path: readonly string[]): Read {
  let node: unknown = tree;
  for (const step of path) {
    node = isNamespace(node) ? node[step] : undefined;
  }
  if (!isRead(node)) {
    throw new TypeError(`${path.join('.')} is not callable`);
  }
  return node;
}

/** Whether `key` is `prefix`, or a key under it. */
export function startsWith(key: readonly unknown[], prefix: readonly unknown[]): boolean {
  return prefix.every((part, at) => key[at] === part);
}
