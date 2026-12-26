import { type Dirent, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ANY_DEPTH = '**';

/** Whether `name` is what `pattern` spells, a `*` standing for any run of characters. */
export function matchesWildcard(name: string, pattern: string): boolean {
  const first = pattern.indexOf('*');
  if (first === -1) {
    return name === pattern;
  }
  const last = pattern.lastIndexOf('*');
  const tail = pattern.length - last - 1;
  if (name.length < first + tail) {
    return false;
  }
  if (!name.startsWith(pattern.slice(0, first)) || !name.endsWith(pattern.slice(last + 1))) {
    return false;
  }
  const between = pattern.slice(first + 1, last).split('*');
  return holdsInOrder(name.slice(first, name.length - tail), between);
}

function holdsInOrder(text: string, parts: readonly string[]): boolean {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    if (at === -1) {
      return false;
    }
    from = at + part.length;
  }
  return true;
}

/**
 * Every path under `root` that `pattern` names, absolute. Inside a segment a
 * `*` stands for any run of characters, and a `**` segment for directories at
 * any depth, none included.
 */
export function matchingPaths(root: string, pattern: string): string[] {
  return walk(root, pattern.split('/'));
}

function walk(directory: string, [segment = '', ...rest]: readonly string[]): string[] {
  const entries = list(directory);
  if (segment === ANY_DEPTH) {
    const deeper = entries
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => walk(join(directory, entry.name), [segment, ...rest]));
    return [...walk(directory, rest), ...deeper];
  }

  const named = entries.filter((entry) => matchesWildcard(entry.name, segment));
  if (rest.length === 0) {
    return named.map((entry) => join(directory, entry.name));
  }
  return named
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => walk(join(directory, entry.name), rest));
}

function list(directory: string): Dirent[] {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch {
    return [];
  }
}
