import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { LOCK, lockMigrations } from '../commands/migrations';
import { copyExample, type Example } from './example';
import { manifestFor, packageJsonFor, tsconfigFor } from './manifests';
import { type Answers, shellTrees, templateVars, treesFor } from './plan';
import { renderTree, type Vars } from './render';
import { CLI_ROOT, sdkSpec, versions } from './versions';

/** What a new project holds, by path from its root. */
export interface Written {
  files: string[];
  hasPackage: boolean;
}

function renderTrees(trees: readonly string[], target: string, vars: Vars): string[] {
  return trees.flatMap((tree) => renderTree(join(CLI_ROOT, 'templates', tree), target, vars));
}

function writeJson(target: string, rel: string, value: unknown): string {
  const path = join(target, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
  return rel;
}

/** Writes the module `a` describes into `target`, linked to the KROMA checkout
 *  `repo` when it is one of its modules. */
export function writeModule(a: Answers, target: string, repo: string | null): Written {
  const v = versions(repo ?? target);
  const files = renderTrees(treesFor(a), target, templateVars(a, v));
  files.push(writeJson(target, 'module.json', manifestFor(a, v)));
  const pkg = packageJsonFor(a, v);
  if (pkg) {
    files.push(writeJson(target, 'package.json', pkg));
  }
  const tsconfig = tsconfigFor(a, repo ? relative(repo, target).split('/').length : 0);
  if (tsconfig) {
    files.push(writeJson(target, 'tsconfig.json', tsconfig));
  }
  if (lockMigrations({ dir: target }).length > 0) {
    files.push(`migrations/${LOCK}`);
  }
  return { files, hasPackage: pkg !== null };
}

/** Writes an example into `target` as the author's own module, `id`. */
export function writeExample(example: Example, id: string, target: string): Written {
  const v = versions(target);
  const { name } = example.manifest;
  const a: Answers = { id, name, description: '', kind: 'full', storage: true, inRepo: false };
  const shell = renderTrees(shellTrees(a), target, templateVars(a, v));
  const own = copyExample(example, { id, target, sdk: sdkSpec(v) });
  return { files: [...new Set([...shell, ...own])], hasPackage: true };
}
