import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { addedFile, basePath, type ChangedFile, parseDiff } from './changes';
import { git } from '@kromatv/bundler/git';

/** The commit a branch left `ref` at: what its changes are measured against. */
export async function mergeBase(root: string, ref: string): Promise<string> {
  try {
    return (await git(root, ['merge-base', ref, 'HEAD'])).trim();
  } catch (cause) {
    throw new Error(`no common commit with ${ref}: fetch it, or name another with --base`, {
      cause,
    });
  }
}

/**
 * Every file the working tree adds, modifies or moves against `base`, committed
 * or not, with its changed lines. A file git does not track yet counts as added.
 */
export async function changedFiles(root: string, base: string): Promise<ChangedFile[]> {
  const diff = await git(root, ['diff', '-U0', '--find-renames', '--diff-filter=AMR', base]);
  const untracked = await git(root, ['ls-files', '-z', '--others', '--exclude-standard']);
  const added = untracked.split('\0').filter((file) => file.length > 0);
  return [...parseDiff(diff), ...added.map(addedFile)].filter((change) =>
    existsSync(join(root, change.file)),
  );
}

export interface BaseCopy {
  root: string;
  base: string;
  into: string;
}

/**
 * Writes the `base` version of each changed file under `into`, at the path it
 * has now, so a moved file is compared with what it was before the move.
 */
export async function checkOutBase(copy: BaseCopy, changes: readonly ChangedFile[]): Promise<void> {
  if (changes.length === 0) {
    return;
  }
  const tree = mkdtempSync(join(tmpdir(), 'kroma-quality-tree-'));
  try {
    const restore = ['restore', `--source=${copy.base}`, '--worktree', '--'];
    await git(copy.root, [`--work-tree=${tree}`, ...restore, ...changes.map(basePath)]);
    changes.forEach((change) => placeBase(tree, copy.into, change));
  } finally {
    rmSync(tree, { recursive: true });
  }
}

function placeBase(tree: string, into: string, change: ChangedFile): void {
  const target = join(into, change.file);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(tree, basePath(change)), target);
}
