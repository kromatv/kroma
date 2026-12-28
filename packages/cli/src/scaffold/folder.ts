import { mkdirSync, readdirSync } from 'node:fs';
import { exec } from '../exec';

/** Makes `target` when it is not there, and refuses one that holds anything but
 *  a git history. */
export function emptyFolder(target: string): string {
  mkdirSync(target, { recursive: true });
  if (readdirSync(target).some((name) => name !== '.git')) {
    throw new Error(`${target} exists and is not empty`);
  }
  return target;
}

/** Starts a git history in `target`, unless it is already in one. */
export async function startHistory(target: string): Promise<void> {
  const git = (...args: string[]) =>
    exec('git', args, { cwd: target, quiet: true }).catch(() => null);
  const inside = await git('rev-parse', '--is-inside-work-tree');
  if (inside && inside.exitCode !== 0) {
    await git('init', '--quiet', '--initial-branch=main');
  }
}

/** Runs `bun install` in `cwd`, and says why when it fails. */
export async function installed(cwd: string): Promise<boolean> {
  const result = await exec('bun', ['install'], { cwd, quiet: true });
  if (result.exitCode !== 0) {
    console.error(result.stderr);
  }
  return result.exitCode === 0;
}
