import type { NumberValue, TextValue } from '../template/schema';

/** Where a binding is read: the widget's data, and the item an `each` is on. */
export type Scope = { root: unknown; item?: unknown };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function step(value: unknown, key: string): unknown {
  if (Array.isArray(value)) {
    return /^\d+$/.test(key) ? value[Number(key)] : undefined;
  }
  return isRecord(value) ? value[key] : undefined;
}

/** Reads a dotted path; a leading `/` starts from the root even inside `each`. */
export function read(path: string, scope: Scope): unknown {
  const fromRoot = path.startsWith('/') || scope.item === undefined;
  const start = fromRoot ? scope.root : scope.item;
  const keys = path.replace(/^\//, '').split('.').filter(Boolean);
  return keys.reduce((value: unknown, key) => step(value, key), start);
}

/** The rule `when` follows: an empty string, zero, an empty list and a missing
 * value are all false. */
export function truthy(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === 'string') {
    return value.length > 0;
  }
  if (typeof value === 'number') {
    return value !== 0 && !Number.isNaN(value);
  }
  return Boolean(value);
}

export function text(value: TextValue, scope: Scope): string {
  if (typeof value === 'string') {
    return value;
  }
  const found = read(value.bind, scope);
  if (typeof found === 'string') {
    return found;
  }
  return typeof found === 'number' ? String(found) : '';
}

export function fraction(value: NumberValue, scope: Scope): number {
  const found = typeof value === 'number' ? value : read(value.bind, scope);
  if (typeof found !== 'number' || Number.isNaN(found)) {
    return 0;
  }
  return Math.min(1, Math.max(0, found));
}

export function list(path: string, scope: Scope): unknown[] {
  const found = read(path, scope);
  return Array.isArray(found) ? found : [];
}
