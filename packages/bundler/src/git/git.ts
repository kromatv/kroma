import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;

/**
 * What `git <args>` prints when run in `root`, up to 256 MiB, enough for a
 * whole log with its name-status. Rejects when git exits with an error.
 */
export async function git(root: string, args: readonly string[]): Promise<string> {
  const { stdout } = await run('git', [...args], { cwd: root, maxBuffer: MAX_OUTPUT_BYTES });
  return stdout;
}
