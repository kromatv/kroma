import { join } from 'node:path';
import { $ } from 'bun';
import { root } from '../root';

/** Runs cargo with `args` in the server's workspace, with no debug info, and throws when it fails. */
export async function cargoInServer(args: readonly string[]): Promise<void> {
  console.log(`\n=== cargo ${args.join(' ')}`);
  const env = { ...process.env, CARGO_PROFILE_DEV_DEBUG: '0' };
  const ran = await $`cargo ${args}`.cwd(join(root, 'server')).env(env).nothrow();
  if (ran.exitCode !== 0) {
    throw new Error(`cargo ${args[0]} failed`);
  }
}
