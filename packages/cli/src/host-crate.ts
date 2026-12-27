import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLI_ROOT, repoRoot } from './scaffold/versions';

/** The `Cargo.toml` of a crate that hosts a module on this machine: the
 *  repository's own, else the one the SDK carries beside this CLI. */
export function hostCrate(name: string, cwd: string): string {
  const repo = repoRoot(cwd);
  const crate = repo ? join(repo, 'server', 'crates', name) : join(CLI_ROOT, 'rust', name);
  const manifest = join(crate, 'Cargo.toml');
  if (!existsSync(manifest)) {
    throw new Error(`no ${name} at ${crate}: reinstall @kromatv/sdk`);
  }
  return manifest;
}
