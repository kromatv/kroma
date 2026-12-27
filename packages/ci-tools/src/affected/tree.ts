import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The files of a repository, and what each one says. */
export interface Tree {
  files: readonly string[];
  read(file: string): string;
}

const run = (cmd: string, args: readonly string[], cwd: string) =>
  execFileSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

/** The files git tracks under `root`, and the new ones it does not ignore. */
export function trackedTree(root: string): Tree {
  const listed = run('git', ['ls-files', '--cached', '--others', '--exclude-standard'], root);
  return {
    files: listed.split('\n').filter((file) => file !== '' && existsSync(join(root, file))),
    read: (file) => readFileSync(join(root, file), 'utf8'),
  };
}
