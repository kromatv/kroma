import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { $ } from 'bun';
import { addedFile, basePath, type ChangedFile, parseDiff } from './changes';

/** The commit a branch left `ref` at: what its changes are measured against. */
export async function mergeBase(root: string, ref: string): Promise<string> {
  const found = await $`git merge-base ${ref} HEAD`.cwd(root).quiet().nothrow();
  if (found.exitCode !== 0) {
    throw new Error(`no common commit with ${ref}: fetch it, or name another with --base`);
  }
  return found.stdout.toString().trim();
}

/**
 * Every file the working tree adds, modifies or moves against `base`, committed
 * or not, with its changed lines. A file git does not track yet counts as added.
 */
export async function changedFiles(root: string, base: string): Promise<ChangedFile[]> {
  const diff = await $`git diff -U0 --find-renames --diff-filter=AMR ${base}`
    .cwd(root)
    .quiet()
    .text();
  const untracked = await $`git ls-files -z --others --exclude-standard`.cwd(root).quiet().text();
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
  const archive = mkdtempSync(join(tmpdir(), 'kroma-quality-archive-'));
  try {
    if (changes.length > 0) {
      await $`git archive ${copy.base} -- ${changes.map(basePath)} | tar -x -C ${archive}`
        .cwd(copy.root)
        .quiet();
    }
    changes.forEach((change) => placeBase(archive, copy.into, change));
  } finally {
    rmSync(archive, { recursive: true, force: true });
  }
}

function placeBase(archive: string, into: string, change: ChangedFile): void {
  const target = join(into, change.file);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(archive, basePath(change)), target);
}
