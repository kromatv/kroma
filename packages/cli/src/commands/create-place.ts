import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { emptyFolder } from '../scaffold/folder';
import type { Place } from '../scaffold/place';
import type { Site } from '../scaffold/write';
import { isBareId } from './create-answers';

/** The empty folder a module is written to: the one asked for, else one named
 *  after its id, under `modules/` in a repository that holds several. */
export function folderFor(dir: string | undefined, id: string, place: Place): string {
  const { cwd, home, root } = place;
  const modules = root ? join(root, 'modules') : cwd;
  const target = dir && !isBareId(dir) ? resolve(cwd, dir) : join(modules, id);
  if (home === 'shared' && dirname(target) !== modules) {
    throw new Error(`the modules of this repository go in ${modules}: leave the folder out`);
  }
  return emptyFolder(target);
}

function cdTo(cwd: string, dir: string): string[] {
  const rel = relative(cwd, dir);
  return rel ? [`cd ${rel}`] : [];
}

/** What to type next, one command a line. */
export function nextSteps({ target, cwd, home, root }: Site): string {
  const kroma = home === 'kroma' ? 'bun run kroma' : 'bunx kroma';
  const here = root ? ` ${relative(root, target)}` : '';
  const tested = existsSync(join(target, 'server'));
  return [
    ...cdTo(cwd, root ?? target),
    `${kroma} dev${here}    # run it on a KROMA server, and rebuild it on every save`,
    `${kroma} icon${here}   # draw its icon, in the browser`,
    ...(tested ? [`${kroma} test${here}   # run its tests`] : []),
  ].join('\n');
}
