import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { $ } from 'bun';
import { root } from '../root';
import type { Workspace } from './rust-workspaces';

/** Runs `kroma audit` over the modules of `list`: what each attempts against what it declares. */
export async function auditModules(list: readonly Workspace[]): Promise<void> {
  const dirs = list
    .map((ws) => join(root, 'modules', ws.id))
    .filter((dir) => existsSync(join(dir, 'module.json')));
  if (dirs.length === 0) {
    console.log('no module to audit');
    return;
  }
  const audited = await $`bun packages/cli/src/cli.ts audit ${dirs}`.cwd(root).nothrow();
  if (audited.exitCode !== 0) {
    throw new Error('a module attempted something it does not declare, or could not be audited');
  }
}
