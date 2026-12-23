import { $ } from 'bun';
import { oneByOne } from '../one-by-one';
import { cargoEnv, type Workspace } from './rust-workspaces';

/** One cargo command, spelled for each workspace it runs in. */
export interface CargoRun {
  verb: string;
  args: (ws: Workspace) => string[];
}

/** Runs cargo with `args` in `ws`, and says whether it passed. */
export async function cargoPasses(ws: Workspace, args: string[]): Promise<boolean> {
  console.log(`\n=== ${ws.id}: cargo ${args.join(' ')}`);
  const result = await $`cargo ${args}`.cwd(ws.dir).env(cargoEnv(ws)).nothrow();
  return result.exitCode === 0;
}

/** Runs one command in every workspace of `list`, then fails naming each that did. */
export async function runEach({ verb, args }: CargoRun, list: readonly Workspace[]): Promise<void> {
  const passed = await oneByOne(list, (ws) => cargoPasses(ws, args(ws)));
  const failed = list.filter((_ws, i) => !passed[i]).map((ws) => ws.id);
  if (failed.length > 0) {
    throw new Error(`${verb} failed in: ${failed.join(', ')}`);
  }
  console.log(`\n${verb}: every workspace passed`);
}
