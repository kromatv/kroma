import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { git } from '@kromatv/bundler/git';

const SETTINGS = [
  ['user.name', 'Test'],
  ['user.email', 'test@example.test'],
  ['commit.gpgsign', 'false'],
  ['core.hooksPath', '/dev/null'],
].flatMap(([key, value]) => ['-c', `${key}=${value}`]);

/** Runs git in `root` with a fixed author, no signing and no hooks. */
export const gitIn = (root: string, ...args: string[]) => git(root, [...SETTINGS, ...args]);

/** Writes each file under `root`, with the directories it needs. */
export function write(root: string, files: Readonly<Record<string, string>>): void {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }
}

/** A new repository in a temporary directory whose one commit holds `files`. */
export async function repository(files: Readonly<Record<string, string>>): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'kroma-quality-git-'));
  await gitIn(root, 'init', '-q');
  write(root, files);
  await gitIn(root, 'add', '-A');
  await gitIn(root, 'commit', '-q', '-m', 'base');
  return root;
}
