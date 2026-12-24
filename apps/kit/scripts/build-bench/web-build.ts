import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { weigh } from '../bench/builds';
import type { Run } from './result';

const run = promisify(execFile);

/** Builds the web client of `repo` for production: how long, and what it weighs. */
export async function webBuild(repo: string): Promise<Pick<Run, 'build' | 'jsGzip' | 'css'>> {
  const cwd = join(repo, 'clients/web');
  const start = performance.now();
  await run('bun', ['x', 'vite', 'build'], { cwd, maxBuffer: Number.POSITIVE_INFINITY });
  const build = performance.now() - start;
  const { jsGzip = 0, css = 0 } = weigh({ name: repo, dir: join(cwd, 'dist/client') }) ?? {};
  return { build, jsGzip, css };
}
