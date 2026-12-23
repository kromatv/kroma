import { REMOTE_ENTRY } from '@kromatv/module-sdk/shared';
import type { Rolldown } from 'vite';
import { byCodeUnit } from '../sort';

/** The names a file takes from each package the host provides. */
export type Reads = Map<string, Set<string>>;

/** Adds the names one more import takes from `key`. */
export function note(reads: Reads, key: string, names: Iterable<string>): void {
  const into = reads.get(key) ?? new Set<string>();
  for (const name of names) {
    into.add(name);
  }
  reads.set(key, into);
}

/** What the remote entry reads as it loads: what it imports, and what every chunk it imports does. */
export function entryReads(
  bundle: Rolldown.OutputBundle,
  reads: ReadonlyMap<string, Reads>,
): Record<string, string[]> {
  const merged: Reads = new Map();
  for (const id of loadedModules(bundle)) {
    for (const [key, names] of reads.get(id) ?? []) {
      note(merged, key, names);
    }
  }
  return Object.fromEntries(
    [...merged]
      .sort(([a], [b]) => byCodeUnit(a, b))
      .map(([key, names]) => [key, [...names].sort(byCodeUnit)]),
  );
}

function loadedModules(bundle: Rolldown.OutputBundle): string[] {
  const modules: string[] = [];
  const files = new Set([REMOTE_ENTRY]);
  for (const file of files) {
    const chunk = bundle[file];
    if (chunk?.type !== 'chunk') {
      continue;
    }
    modules.push(...chunk.moduleIds);
    for (const imported of chunk.imports) {
      files.add(imported);
    }
  }
  return modules;
}
