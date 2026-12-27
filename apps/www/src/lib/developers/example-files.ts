import type { CodeWord } from '../code-words.ts';

/** The files of the example the page shows, in the order a reader meets them. */
export const EXAMPLE_FILES = [
  'module.json',
  'server/src/lib.rs',
  'server/src/kept.rs',
  'server/src/evening.rs',
  'server/src/row.rs',
  'server/src/webhook.rs',
  'server/src/settings.rs',
  'server/src/tests.rs',
  'migrations/0001_kept.sql',
  'ui/src/module.tsx',
  'ui/src/tonight-page.tsx',
  'ui/src/api.gen.ts',
  'locales/en.json',
  'locales/fr.json',
] as const;

export type ExamplePath = (typeof EXAMPLE_FILES)[number];

/** The files the page shows of each smaller example, by the name of its folder. */
export const SMALL_FILES = {
  dim: ['server/src/lib.rs', 'server/src/tests.rs'],
  week: ['server/src/lib.rs', 'module.json'],
  next: ['server/src/lib.rs', 'module.json'],
  diary: ['server/src/lib.rs', 'ui/src/diary-page.tsx', 'migrations/0001_seen.sql'],
  bedtime: ['ui/src/bedtime-page.tsx'],
} as const;

export type SmallName = keyof typeof SMALL_FILES;

export interface SourceFile {
  path: string;
  code: string;
  lines: CodeWord[][];
}
