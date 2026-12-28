import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { CLI_ROOT, repoRoot } from './scaffold/versions';

const PROFILE = 'module-host';

const SETTINGS = ['inherits="release"', 'lto=false', 'codegen-units=16'];

/** Builds a host with optimisations: without them, it compiles each component
 *  it starts several times slower. */
export const HOST_PROFILE = [
  '--profile',
  PROFILE,
  ...SETTINGS.flatMap((setting) => ['--config', `profile.${PROFILE}.${setting}`]),
];

/** The directory one of the hosts built with {@link HOST_PROFILE} is in, when
 *  they are built in `target`. */
export const hostOutput = (target: string): string => join(target, PROFILE);

/** Where the hosts are built, beside what the modules build in `target`. */
export const hostTarget = (target: string): string => join(target, 'hosts');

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
