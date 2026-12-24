import type { Commit } from './commits';

const TRIPLET = /^(\d+)\.(\d+)\.(\d+)$/;

const MAJOR = 0;
const MINOR = 1;
const PATCH = 2;

const PART_OF_TYPE = new Map([
  ['feat', MINOR],
  ['fix', PATCH],
  ['perf', PATCH],
]);

const partOf = ({ breaking, type }: Commit): number | undefined =>
  breaking ? MAJOR : PART_OF_TYPE.get(type);

/**
 * The version the commits since `last` make: below 1.0 a breaking change
 * bumps the minor and anything else releasable the patch; from 1.0 on,
 * breaking is major, `feat` minor, `fix` and `perf` patch. Null when no
 * commit is releasable.
 */
export function nextVersion(last: string, commits: readonly Commit[]): string | null {
  const match = TRIPLET.exec(last);
  if (!match) {
    throw new Error(`'${last}' is not X.Y.Z`);
  }
  const parts = match.slice(1).map(Number);
  const bumped = commits.map(partOf).filter((part) => part !== undefined);
  if (bumped.length === 0) {
    return null;
  }
  const strongest = Math.min(...bumped);
  const part = parts[MAJOR] === 0 ? Math.min(strongest + 1, PATCH) : strongest;
  return [...parts.slice(0, part), (parts[part] ?? 0) + 1, 0, 0].slice(0, parts.length).join('.');
}
