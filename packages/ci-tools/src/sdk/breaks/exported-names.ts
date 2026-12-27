import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const LIST = /^export (type )?\{([^}]*)\}/gm;
const STAR = /^export \* from '([^']+)'/gm;
const DECLARED =
  /^export (?:declare )?(?:abstract )?(const|let|function|class|enum|interface|type) ([\w$]+)/gm;

const TYPES: ReadonlySet<string> = new Set(['interface', 'type']);

/** What an entry exports: each name, and whether it is a type alone. */
export type ExportedNames = Map<string, { type: boolean }>;

function listed(text: string): [string, { type: boolean }][] {
  return [...text.matchAll(LIST)].flatMap(([, allTypes, names = '']) =>
    names
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name): [string, { type: boolean }] => [
        name.replace(/^type /, '').replace(/^.* as /, ''),
        { type: allTypes !== undefined || name.startsWith('type ') },
      ]),
  );
}

function declared(text: string): [string, { type: boolean }][] {
  return [...text.matchAll(DECLARED)].map(([, kind = '', name = '']) => [
    name,
    { type: TYPES.has(kind) },
  ]);
}

function fileOf(from: string, specifier: string): string {
  const base = join(dirname(from), specifier.replace(/\.tsx?$/, ''));
  const file = [`${base}.d.ts`, join(base, 'index.d.ts')].find((path) => existsSync(path));
  if (file === undefined) {
    throw new Error(`${from} re-exports ${specifier}, which is not a declaration beside it`);
  }
  return file;
}

function starred(entry: string, text: string): [string, { type: boolean }][] {
  return [...text.matchAll(STAR)].flatMap(([, specifier = '']) =>
    Array.from(exportedNames(fileOf(entry, specifier))),
  );
}

/** The names the declaration file `entry` exports, its `export *` followed. */
export function exportedNames(entry: string): ExportedNames {
  const text = readFileSync(entry, 'utf8');
  return new Map([...starred(entry, text), ...declared(text), ...listed(text)]);
}
