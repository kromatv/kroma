import { execFile } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import type { Weight } from './result';

const run = promisify(execFile);

const ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

const CHECKOUTS = join(realpathSync(tmpdir()), 'kroma-kit-bench');

const PAGE = ['bench.html', 'vite.bench.config.ts', 'src/bench'];

/** Something to measure. `dir` is null for an app that is already installed. */
export interface Build {
  readonly name: string;
  readonly dir: string | null;
}

async function git(...args: string[]): Promise<string> {
  const { stdout } = await run('git', args, { cwd: ROOT });
  return stdout.trim();
}

async function built(repo: string, name: string): Promise<Build> {
  const cwd = join(repo, 'apps/kit');
  await run('bun', ['x', 'vite', 'build', '--config', 'vite.bench.config.ts'], { cwd });
  return { name, dir: join(cwd, 'dist/bench') };
}

/** The bench over the files as they are now. */
export const buildHere = (): Promise<Build> => built(ROOT, WORKING_TREE.name);

/** A copy of the repository, by the name a report gives it. */
export interface Checkout {
  readonly name: string;
  readonly repo: string;
}

/** The files as they are now. */
export const WORKING_TREE: Checkout = { name: 'the working tree', repo: ROOT };

/** The repository at `ref`, checked out apart from this one with its own
 *  dependencies, and kept for the next comparison. */
export async function checkoutAt(ref: string): Promise<Checkout> {
  const sha = await git('rev-parse', '--short=10', `${ref}^{commit}`);
  const repo = join(CHECKOUTS, sha);
  if (!existsSync(repo)) {
    await git('worktree', 'add', '--force', '--detach', repo, sha);
    await run('bun', ['install', '--frozen-lockfile'], { cwd: repo });
  }
  return { name: ref === sha ? sha : `${ref} (${sha})`, repo };
}

/** The bench over the repository at `ref`. The bench is always this one,
 *  whatever `ref` holds. */
export async function buildAt(ref: string): Promise<Build> {
  const { name, repo } = await checkoutAt(ref);
  for (const path of PAGE) {
    cpSync(join(ROOT, 'apps/kit', path), join(repo, 'apps/kit', path), { recursive: true });
  }
  return built(repo, name);
}

const sum = (sizes: readonly number[]) => sizes.reduce((total, size) => total + size, 0);

/** What a build's scripts and stylesheets weigh, in bytes. */
export function weigh({ dir }: Build): Weight | null {
  if (dir === null) {
    return null;
  }
  const assets = join(dir, 'assets');
  const files = readdirSync(assets).map((name) => join(assets, name));
  const js = files.filter((file) => file.endsWith('.js'));
  const css = files.filter((file) => file.endsWith('.css'));
  return {
    js: sum(js.map((file) => statSync(file).size)),
    jsGzip: sum(js.map((file) => gzipSync(readFileSync(file)).length)),
    css: sum(css.map((file) => statSync(file).size)),
  };
}
