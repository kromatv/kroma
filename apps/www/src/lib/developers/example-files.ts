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
  'ui/src/TonightPage.tsx',
  'ui/src/api.gen.ts',
  'locales/en.json',
  'locales/fr.json',
] as const;

export type ExamplePath = (typeof EXAMPLE_FILES)[number];

export interface SourceFile {
  path: ExamplePath;
  code: string;
  lines: CodeWord[][];
}
