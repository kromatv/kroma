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

const OWN_NAMES = new Set(['@kromatv/cli', PUBLIC_NAME]);

/** `dir` and every folder it is in, the nearest first. */
export function andAbove(dir: string): string[] {
  const parent = dirname(dir);
  return parent === dir ? [dir] : [dir, ...andAbove(parent)];
}

function isOwn(dir: string): boolean {
  const manifest = join(dir, 'package.json');
  return existsSync(manifest) && OWN_NAMES.has(JSON.parse(readFileSync(manifest, 'utf8')).name);
}

/** The root of the package this CLI came in, for a file at `from` inside it. */
export function packageRoot(from: string): string {
  const root = andAbove(from).find(isOwn);
  if (!root) {
    throw new Error('kroma: cannot find my own package.json');
  }
  return root;
}

/** This CLI's own package: `packages/cli` here, the SDK package once published. */
export const CLI_ROOT = packageRoot(import.meta.dirname);

const PackageJson = z.object({ version: z.string() });

/** The version of the package this CLI came in, `0.0.0` inside the repository. */
export function ownVersion(): string {
  const manifest = readFileSync(join(CLI_ROOT, 'package.json'), 'utf8');
  return PackageJson.parse(JSON.parse(manifest)).version;
}

/** What this CLI was installed as, `own`, and what the tree it runs in pins.
 *  Inside the repository every version is `0.0.0`, so the server's own version
 *  stands in. */
export function versions(cwd: string, own = ownVersion()): Versions {
  const repo = repoRoot(cwd);
  const server = repo && pinned(join(repo, 'server', 'Cargo.toml'), 'version');
  const sdk = own === UNRELEASED ? (server ?? UNRELEASED) : own;
  const channel = repo && pinned(join(repo, 'rust-toolchain.toml'), 'channel');
  return {
    sdk,
    server: server ?? sdk,
    rustChannel: channel ?? '1.100.0',
  };
}

function isCheckout(dir: string): boolean {
  return existsSync(join(dir, 'server', 'Cargo.toml')) && existsSync(join(dir, 'modules'));
}

/** The KROMA checkout `cwd` is inside, if any. */
export function repoRoot(cwd: string): string | null {
  return andAbove(cwd).find(isCheckout) ?? null;
}

function pinned(path: string, key: string): string | undefined {
  const toml = existsSync(path) ? readFileSync(path, 'utf8') : '';
  return new RegExp(String.raw`^${key}\s*=\s*"([^"]+)"`, 'm').exec(toml)?.[1];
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
