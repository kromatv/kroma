import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { sourceFiles } from '@kromatv/i18n-tools';
import { variantOf } from './rust.ts';

/** One line of the code that asks for a flag. */
export interface Use {
  readonly file: string;
  readonly line: number;
  /** In a test, which keeps no feature behind a flag. */
  readonly isTest: boolean;
}

/** Every line of the code that asks for a flag, by its key. */
export type Uses = ReadonlyMap<string, readonly Use[]>;

const ASKED = /(?:useFlag\(|isFlagOn\(|\bflag=)\s*["'](\w+)["']|\bFlag::([A-Z]\w*)/g;
const TEST = /\.(?:test|fixture)\.tsx?$|\/tests?(?:\/|\.rs$)|\/it_[^/]*(?:\/|\.rs$)/;
const DECLARED = /\/flags\/declared\.rs$/;

function lineAt(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

function usesIn(root: string, path: string): (Use & { name: string })[] {
  const text = readFileSync(path, 'utf8');
  const file = relative(root, path);
  return [...text.matchAll(ASKED)].map((match) => ({
    name: variantOf(match[1] ?? match[2] ?? ''),
    file,
    line: lineAt(text, match.index),
    isTest: TEST.test(path),
  }));
}

/** Where the TypeScript and the Rust under `root` ask for each of `keys`. */
export function findUses(root: string, keys: readonly string[]): Uses {
  const uses = new Map<string, Use[]>(keys.map((key) => [key, []]));
  const keyOf = new Map(keys.map((key) => [variantOf(key), key]));
  const paths = sourceFiles(root).filter((path) => !DECLARED.test(path));
  for (const { name, ...use } of paths.flatMap((path) => usesIn(root, path))) {
    uses.get(keyOf.get(name) ?? '')?.push(use);
  }
  return uses;
}

/** Where the code under `root` asks for one flag. */
export function usesOf(root: string, key: string): readonly Use[] {
  return findUses(root, [key]).get(key) ?? [];
}
