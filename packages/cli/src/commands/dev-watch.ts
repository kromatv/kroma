import { existsSync, watch } from 'node:fs';
import { join, relative } from 'node:path';
import type { Project } from '../project';

const DEBOUNCE_MS = 120;

/** What a save makes the dev loop do again: build a half, both for a contract
 *  in `points/`, or only pack. */
export type Part = 'server' | 'ui' | 'points' | 'bundle';

const PARTS: readonly [RegExp, Part | null][] = [
  [/^(?:\.\.|dist|\.bundle)/, null],
  [/^server\/.*(?:\.rs|Cargo\.toml)$/s, 'server'],
  [/^migrations\/(?:[^/]+\.sql|migrations\.lock)$/, 'server'],
  [/^ui\/(?:.*\/)?dist\/|^ui\/.*node_modules/s, null],
  [/^ui\/src\/(?:api\.gen\.ts|messages\.d\.ts|slots\.d\.ts)$/, null],
  [/^points\/[^/]+\.json$/, 'points'],
  [/^(?:ui|locales)\//, 'ui'],
  [/^module\.json$/, 'ui'],
  [/^icon\./, 'bundle'],
];

const WATCHED = [
  'server/src',
  'server/Cargo.toml',
  'migrations',
  'ui/src',
  'points',
  'locales',
  'module.json',
  'icon.svg',
  'icon.png',
];

export function partOf(project: Project, file: string): Part | null {
  const rel = relative(project.dir, file);
  return PARTS.find(([files]) => files.test(rel))?.[1] ?? null;
}

/** Watches the module's sources and calls `onSave` once per part after a
 *  burst of saves settles. Resolves the folders it watches; `signal` stops it. */
export function watchProject(
  project: Project,
  onSave: (part: Part, file: string) => void,
  signal?: AbortSignal,
): string[] {
  const timers = new Map<Part, ReturnType<typeof setTimeout>>();
  const roots = WATCHED.map((r) => join(project.dir, r)).filter((r) => existsSync(r));
  for (const root of roots) {
    watch(root, { recursive: true, signal }, (_event, name) => {
      const file = join(root, String(name));
      const part = partOf(project, file);
      if (!part) {
        return;
      }
      clearTimeout(timers.get(part));
      timers.set(
        part,
        setTimeout(() => onSave(part, file), DEBOUNCE_MS),
      );
    });
  }
  return roots;
}
