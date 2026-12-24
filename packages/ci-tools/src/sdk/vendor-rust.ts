import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse as parseToml } from 'smol-toml';
import { CLOSURE } from './crate-closure';
import { standaloneCargoToml, Workspace } from './standalone-cargo';

export interface VendorOptions {
  /** The repository's `server/` directory. */
  serverDir: string;
  /** Where the crates land: `packages/module-sdk/rust`. */
  outDir: string;
  /** The version every vendored crate carries (the SDK's own). */
  version: string;
}

/** Copies the closure out of `server/crates` as a self-contained cargo
 *  workspace, so a module outside this repository path-depends on it from
 *  inside `node_modules`. */
export function vendorRust(options: VendorOptions): string[] {
  const workspace = Workspace.parse(
    parseToml(readFileSync(join(options.serverDir, 'Cargo.toml'), 'utf8')),
  );
  rmSync(options.outDir, { recursive: true, force: true });
  mkdirSync(options.outDir, { recursive: true });
  const written: string[] = [];
  for (const crate of CLOSURE) {
    const from = join(options.serverDir, 'crates', crate);
    if (!existsSync(from)) {
      throw new Error(`no crate at ${from}`);
    }
    const to = join(options.outDir, crate);
    cpSync(from, to, {
      recursive: true,
      filter: (src) => !/\/(target|tests|benches)(\/|$)/.test(src),
    });
    const manifest = standaloneCargoToml(
      readFileSync(join(to, 'Cargo.toml'), 'utf8'),
      workspace.workspace,
    ).replace(/^version\s*=\s*"[^"]*"/m, `version = ${JSON.stringify(options.version)}`);
    writeFileSync(join(to, 'Cargo.toml'), manifest);
    written.push(crate);
  }
  writeFileSync(
    join(options.outDir, 'Cargo.toml'),
    `[workspace]\nresolver = "2"\nmembers = [${CLOSURE.map((c) => JSON.stringify(c)).join(', ')}]\n`,
  );
  return written;
}
