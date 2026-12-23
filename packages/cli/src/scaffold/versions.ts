import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PUBLIC_NAME } from '@kromatv/module-sdk/shared';
import { z } from 'zod';
import { releaseOf, UNRELEASED } from '../server-floor';

export interface Versions {
  /** The SDK's own version: what the npm deps and the Rust crates carry. */
  sdk: string;
  /** The server line the module is written against, for `engines.server`. */
  server: string;
  rustChannel: string;
}

/** The workspace package here, or the published one it is bundled into. */
const OWN_NAMES = new Set(['@kromatv/cli', PUBLIC_NAME]);

function packageRoot(from: string): string {
  let dir = from;
  for (;;) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest) && OWN_NAMES.has(JSON.parse(readFileSync(manifest, 'utf8')).name)) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error('kroma: cannot find my own package.json');
    }
    dir = parent;
  }
}

/** This CLI's own package: `packages/cli` here, the SDK package once published. */
export const CLI_ROOT = packageRoot(import.meta.dirname);

const PackageJson = z.object({ version: z.string() });

/** The version of the package this CLI came in, `0.0.0` inside the repository. */
export function ownVersion(): string {
  const manifest = readFileSync(join(CLI_ROOT, 'package.json'), 'utf8');
  return PackageJson.parse(JSON.parse(manifest)).version;
}

/** What this CLI was installed as, and what the tree it runs in pins. Inside the
 *  repository every version is `0.0.0`, so the server's own version stands in. */
export function versions(cwd: string): Versions {
  const own = ownVersion();
  const repo = repoRoot(cwd);
  const server = repo ? serverVersion(repo) : null;
  const sdk = own === UNRELEASED ? (server ?? UNRELEASED) : own;
  const channel = repo ? rustChannel(repo) : null;
  return {
    sdk,
    server: server ?? sdk,
    rustChannel: channel ?? '1.100.0',
  };
}

/** The KROMA checkout `cwd` is inside, if any. */
export function repoRoot(cwd: string): string | null {
  let dir = cwd;
  for (;;) {
    if (existsSync(join(dir, 'server', 'Cargo.toml')) && existsSync(join(dir, 'modules'))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      return null;
    }
    dir = parent;
  }
}

function serverVersion(repo: string): string | null {
  const toml = readFileSync(join(repo, 'server', 'Cargo.toml'), 'utf8');
  return /^version\s*=\s*"([^"]+)"/m.exec(toml)?.[1] ?? null;
}

function rustChannel(repo: string): string | null {
  const path = join(repo, 'rust-toolchain.toml');
  if (!existsSync(path)) {
    return null;
  }
  return /^channel\s*=\s*"([^"]+)"/m.exec(readFileSync(path, 'utf8'))?.[1] ?? null;
}

/** The servers a new module runs on: the release its SDK belongs to, or any
 *  later one. A canary counts as the release it comes before. */
export function serverRange(version: string): string {
  const release = releaseOf(version);
  return release === UNRELEASED ? '*' : `>=${release}`;
}

/** The dependency a project of its own has on the published SDK, at this CLI's
 *  own version. */
export function sdkSpec(v: Versions): string {
  return v.sdk === UNRELEASED ? '*' : `^${v.sdk}`;
}
