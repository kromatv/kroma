import { compareRaw, floorOf, parse } from '@kromatv/registry';

/** What a build no release was cut from calls itself. */
export const UNRELEASED = '0.0.0';

/** The release a version belongs to: `0.1.41-canary.12` is a build of `0.1.41`,
 *  and a server built with it calls itself that. */
export function releaseOf(version: string): string {
  return version.split(/[-+]/)[0] ?? version;
}

/** What a module needs from the server, as its manifest declares it. */
export interface Floored {
  id: string;
  engines?: Record<string, string> | null;
}

/**
 * Why no server could run `module`, when its server floor is past `version`, the
 * release being prepared (the server's own version in this repository, else the
 * SDK's). `null` when a server built from `version` would accept it, or when
 * either version is one this cannot order.
 */
export function floorBeyondRelease(module: Floored, version: string): string | null {
  const release = releaseOf(version);
  const range = module.engines?.server;
  const floor = range ? floorOf(range) : null;
  if (!floor || !parse(release) || release === UNRELEASED) {
    return null;
  }
  if (compareRaw(floor, release) <= 0) {
    return null;
  }
  return `${module.id}: needs server ${floor}, past ${release}, the release being prepared, so no server could run it`;
}
