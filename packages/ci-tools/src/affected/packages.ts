import { dirname } from 'node:path';
import { z } from 'zod';
import type { Tree } from './tree';

const Targets = z.record(z.string(), z.unknown());

const Manifest = z.object({
  name: z.string().default(''),
  main: z.string().default('index'),
  exports: z.union([z.string(), Targets]).optional(),
  imports: Targets.default({}),
});

/** One workspace: where it is, and the paths its manifest gives a name to. */
export interface Package {
  dir: string;
  name: string;
  /** What other packages may import, by subpath: `.`, `./kit/*`. Everything, when it lists nothing. */
  exports: Readonly<Record<string, readonly string[]>>;
  /** What its own files may import, by alias: `#ui/*`. */
  imports: Readonly<Record<string, readonly string[]>>;
}

const MANIFEST = /^(?:apps|clients|modules|packages)\/[^/]+\/package\.json$/;

function leaves(target: unknown): string[] {
  if (typeof target === 'string') {
    return [target];
  }
  return target !== null && typeof target === 'object' ? Object.values(target).flatMap(leaves) : [];
}

const named = (targets: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(Object.entries(targets).map(([name, target]) => [name, leaves(target)]));

function exportsOf({ main, exports }: z.infer<typeof Manifest>): Package['exports'] {
  if (exports === undefined) {
    return { '.': [main], './*': ['*'] };
  }
  return typeof exports === 'string' ? { '.': [exports] } : named(exports);
}

function packageOf(file: string, source: string): Package {
  const manifest = Manifest.parse(JSON.parse(source));
  return {
    dir: dirname(file),
    name: manifest.name,
    exports: exportsOf(manifest),
    imports: named(manifest.imports),
  };
}

/** Every workspace of the tree. */
export const packagesOf = (tree: Tree): Package[] =>
  tree.files.filter((file) => MANIFEST.test(file)).map((file) => packageOf(file, tree.read(file)));
