import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { sourceFiles } from '@kromatv/i18n-tools';
import { keyOf } from './rust.ts';

/** One line of the code that asks for a flag. */
export interface Use {
  /** The flag it asks for. */
  readonly key: string;
  readonly file: string;
  readonly line: number;
  /** In a test, which keeps no feature behind a flag. */
  readonly isTest: boolean;
}

const ASKED = /(?<=(?:useFlag\(|isFlagOn\(|\bflag=)\s*["'])\w+(?=["'])|(?<=\bFlag::)[A-Z]\w*/g;
const TEST = /\.(?:test|fixture)\.tsx?$|\/tests?(?:\/|\.rs$)|\/it_[^/]*(?:\/|\.rs$)/;
const DECLARED = '/flags/declared.rs';

function lineAt(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

function usesIn(root: string, path: string): Use[] {
  const text = readFileSync(path, 'utf8');
  const file = relative(root, path);
  return [...text.matchAll(ASKED)].map(({ 0: name, index }) => ({
    key: keyOf(name),
    file,
    line: lineAt(text, index),
    isTest: TEST.test(path),
  }));
}

/** Where the TypeScript and the Rust under `root` ask for each of `keys`. */
export function findUses(root: string, keys: readonly string[]): Use[] {
  const paths = sourceFiles(root).filter((path) => !path.endsWith(DECLARED));
  return paths.flatMap((path) => usesIn(root, path)).filter((use) => keys.includes(use.key));
}
