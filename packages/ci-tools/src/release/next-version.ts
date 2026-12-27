import type { Commit } from './commits';

const TRIPLET = /^(\d+)\.(\d+)\.(\d+)$/;

const RELEASABLE = new Set(['feat', 'fix', 'perf']);

type Triplet = readonly [major: number, minor: number, patch: number];

function triplet(version: string): Triplet {
  const [, major, minor, patch] = TRIPLET.exec(version) ?? [];
  if (!major || !minor || !patch) {
    throw new Error(`'${version}' is not X.Y.Z`);
  }
  return [Number(major), Number(minor), Number(patch)];
}

const isReleasable = ({ breaking, type }: Commit) => breaking || RELEASABLE.has(type);

/**
 * The normal release the commits since `last` make: the next minor, or null
 * when no commit is releasable. The patch is a hotfix's alone, so the two never
 * claim the same number, and a major is chosen by hand, in `server/Cargo.toml`.
 */
export function nextVersion(last: string, commits: readonly Commit[]): string | null {
  const [major, minor] = triplet(last);
  return commits.some(isReleasable) ? `${major}.${minor + 1}.0` : null;
}

/** The hotfix the commits since `last` make, or null when no commit is releasable. */
export function nextPatch(last: string, commits: readonly Commit[]): string | null {
  const [major, minor, patch] = triplet(last);
  return commits.some(isReleasable) ? `${major}.${minor}.${patch + 1}` : null;
}

/** The higher of two versions. */
export function highest(a: string, b: string): string {
  const other = triplet(b);
  const apart = triplet(a)
    .map((part, index) => part - (other[index] ?? 0))
    .find((difference) => difference !== 0);
  return (apart ?? 0) < 0 ? b : a;
}
