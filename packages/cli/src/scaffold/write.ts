import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { LOCK, lockMigrations } from '../commands/migrations';
import { copyExample, type Example } from './example';
import { manifestFor, packageJsonFor, tsconfigFor } from './manifests';
import type { Place } from './place';
import { type Answers, shellTrees, templateVars, treesFor } from './plan';
import { renderTree, type Vars } from './render';
import { CLI_ROOT, sdkSpec, versions } from './versions';

/** What a new project holds, by path from its root. */
export interface Written {
  files: string[];
  hasPackage: boolean;
}

/** The folder a module is written to, in the repository it joins. */
export interface Site extends Place {
  target: string;
}

/** Renders each template tree into `target`. Returns the paths written. */
export function renderTrees(trees: readonly string[], target: string, vars: Vars): string[] {
  return trees.flatMap((tree) => renderTree(join(CLI_ROOT, 'templates', tree), target, vars));
}

/** Writes `value` as JSON to `rel` under `target`. Returns `rel`. */
export function writeJson(target: string, rel: string, value: unknown): string {
  const path = join(target, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  return rel;
}

/** Writes the module `a` describes into `target`, linked to the repository it
 *  joins when there is one. */
export function writeModule(a: Answers, { target, root }: Site): Written {
  const v = versions(root ?? target);
  const files = renderTrees(treesFor(a), target, templateVars(a, v));
  files.push(writeJson(target, 'module.json', manifestFor(a, v)));
  const pkg = packageJsonFor(a, v);
  if (pkg) {
    files.push(writeJson(target, 'package.json', pkg));
  }
  const tsconfig = tsconfigFor(a, root ? relative(root, target).split('/').length : 0);
  if (tsconfig) {
    files.push(writeJson(target, 'tsconfig.json', tsconfig));
  }
  if (lockMigrations({ dir: target }).length > 0) {
    files.push(`migrations/${LOCK}`);
  }
  return { files, hasPackage: pkg !== null };
}

/** Writes an example into `target` as the author's own module, `id`. */
export function writeExample(example: Example, id: string, { target, home }: Site): Written {
  const v = versions(target);
  const { name } = example.manifest;
  const a: Answers = { id, name, description: '', kind: 'full', storage: true, home };
  const shell = renderTrees(shellTrees(a), target, templateVars(a, v));
  const own = copyExample(example, { id, target, home, sdk: sdkSpec(v) });
  return { files: [...new Set([...shell, ...own])], hasPackage: true };
}
