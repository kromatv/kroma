import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { isBareId } from './create-answers';

/** Where a new module goes: the folder the command ran in, and the KROMA
 *  checkout it belongs to when it is one of its modules. */
export interface Place {
  cwd: string;
  repo: string | null;
}

/** The empty folder a module is written to: the one asked for, else one named
 *  after its id, under `modules/` in a checkout. */
export function folderFor(dir: string | undefined, id: string, { cwd, repo }: Place): string {
  const home = repo ? join(repo, 'modules') : cwd;
  const target = dir && !isBareId(dir) ? resolve(cwd, dir) : join(home, id);
  if (existsSync(target) && readdirSync(target).length > 0) {
    throw new Error(`${target} exists and is not empty`);
  }
  mkdirSync(target, { recursive: true });
  return target;
}

function cdTo(cwd: string, dir: string): string[] {
  const rel = relative(cwd, dir);
  return rel ? [`cd ${rel}`] : [];
}

/** What to type next, one command a line. */
export function nextSteps(target: string, { cwd, repo }: Place): string {
  const kroma = repo ? 'bun run kroma' : 'bunx kroma';
  const here = repo ? ` ${relative(repo, target)}` : '';
  const tested = existsSync(join(target, 'server'));
  return [
    ...cdTo(cwd, repo ?? target),
    `${kroma} dev${here}    # run it on a KROMA server, and rebuild it on every save`,
    ...(tested ? [`${kroma} test${here}   # run its tests`] : []),
  ].join('\n');
}
