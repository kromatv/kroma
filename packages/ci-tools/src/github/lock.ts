const LOCK = 'bun.lock';

const CHANGED = /^[+-](?![+-]{2} )/;
const ASKED_BY_A_WORKSPACE = /^[+-] {6}/;

/** Whether all a diff of the lock changes is what the workspaces ask for: a package it adds, drops
 *  or moves has a line of its own, less indented. */
function movesNothing(diff: string): boolean {
  const lines = diff.split('\n').filter((line) => CHANGED.test(line));
  return lines.length > 0 && lines.every((line) => ASKED_BY_A_WORKSPACE.test(line));
}

/** The changed files, without the lock when its diff installs nothing else than before, as when a
 *  workspace starts using another. The manifest changed beside it then says all there is to know. */
export async function withoutQuietLock(
  files: string[],
  diffOf: (lock: string) => Promise<string> | string,
): Promise<string[]> {
  const others = files.filter((file) => file !== LOCK);
  if (others.length === files.length || others.length === 0) {
    return files;
  }
  return movesNothing(await diffOf(LOCK)) ? others : files;
}
