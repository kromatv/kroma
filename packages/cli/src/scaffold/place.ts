import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { z } from 'zod';
import { andAbove, repoRoot } from './versions';

/** What a new module is part of: KROMA's own repository, one that holds
 *  several modules on one SDK, or nothing but itself. */
export type Home = 'kroma' | 'shared' | 'own';

/** Where a command runs, and the root of the repository a new module joins. */
export interface Place {
  cwd: string;
  home: Home;
  root: string | null;
}

/** The workspaces of a repository of modules: one folder each. */
export const MODULE_FOLDERS = 'modules/*';

const Root = z.object({
  workspaces: z.array(z.string()).catch([]),
  dependencies: z.record(z.string(), z.string()).default({}),
});

function holdsModules(dir: string): boolean {
  const path = join(dir, 'package.json');
  if (!existsSync(path)) {
    return false;
  }
  const { workspaces, dependencies } = Root.parse(JSON.parse(readFileSync(path, 'utf8')));
  return workspaces.includes(MODULE_FOLDERS) && PUBLIC_NAME in dependencies;
}

/** The place of a module made in `cwd`. `inRepo` says whether to join the KROMA
 *  checkout, rather than to look for one. */
export function placeOf(cwd: string, { inRepo }: { inRepo?: boolean } = {}): Place {
  const checkout = repoRoot(cwd);
  if (inRepo ?? checkout !== null) {
    return { cwd, home: 'kroma', root: checkout };
  }
  const shared = inRepo === undefined ? andAbove(cwd).find(holdsModules) : undefined;
  return shared ? { cwd, home: 'shared', root: shared } : { cwd, home: 'own', root: null };
}
