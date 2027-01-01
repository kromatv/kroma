import { spawnSync } from 'node:child_process';

const LONGEST_MS = 600_000;

interface Terms {
  readonly cwd?: string;
  readonly longestMs?: number;
}

/** Runs a program to its end and returns what it printed. The arguments never
 * pass through a shell. Throws with what it complained of when it fails. */
export function run(program: string, args: readonly string[], terms: Terms = {}): string {
  const { status, stdout, stderr, error } = spawnSync(program, args, {
    cwd: terms.cwd,
    env: { ...process.env, OMP_THREAD_LIMIT: '1' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: terms.longestMs ?? LONGEST_MS,
  });
  if (error !== undefined) {
    throw new Error(`${[program, ...args].join(' ')}: ${error.message}`);
  }
  if (status !== 0) {
    throw new Error(`${program} ${args.join(' ')} ended with ${status}\n${stderr.trim()}`);
  }
  return stdout;
}
