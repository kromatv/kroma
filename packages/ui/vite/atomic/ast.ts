export interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

export function isNode(value: unknown): value is Node {
  return isObject(value) && 'type' in value && typeof value.type === 'string';
}

/** The node under `key`, or null where the source writes none. */
export function optional(node: object, key: string): Node | null {
  const value: unknown = Reflect.get(node, key);
  return isNode(value) ? value : null;
}

/** The node under `key`, for a field the grammar always fills. */
export function child(node: Node, key: string): Node {
  const value = optional(node, key);
  if (!value) {
    throw new TypeError(`a ${node.type} without its ${key}`);
  }
  return value;
}

/** The nodes listed under `key`, a hole in an array literal being null. */
export function elements(node: object, key: string): (Node | null)[] {
  const value: unknown = Reflect.get(node, key);
  return Array.isArray(value) ? value.map((entry) => (isNode(entry) ? entry : null)) : [];
}

/** The nodes listed under `key`, holes left out. */
export function children(node: object, key: string): Node[] {
  return elements(node, key).filter((entry) => entry !== null);
}

/** The name an identifier or a string key spells. */
export function nameOf(node: Node): string {
  return String(node.name ?? node.value);
}

/** The text a template literal writes between two of its expressions. */
export function cookedOf({ value }: Node): string {
  return isObject(value) && 'cooked' in value ? String(value.cooked) : '';
}
