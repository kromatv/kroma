import { execFileSync } from 'node:child_process';
import { type Commit, parseCommit } from './commits';
import { highest, nextVersion } from './next-version';
import { root } from '../root';

const FIELD = '\x1f';
const RECORD = '\x1e';
const STABLE_TAG = 'v[0-9]*.[0-9]*.[0-9]*';
const NO_TAG = /No names found|No tags can describe|cannot describe/;

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const git = (...args: string[]) => run('git', args);

/**
 * The newest `vX.Y.Z` tag reachable from `to`, without its `v`, skipping
 * prerelease tags and `exclude`, so a re-run of a release does not find its
 * own tag. Module and vendor tags never match. Throws on a shallow clone,
 * where no tag would be found for the wrong reason.
 */
export function lastStable(
  to = 'HEAD',
  exclude?: string,
  prereleases: readonly string[] = [],
): string | null {
  if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
    throw new Error('a shallow clone has no tags to count from; check out with fetch-depth: 0');
  }
  const skipped = [...(exclude ? [`v${exclude}`] : []), ...prereleases];
  const skip = skipped.flatMap((tag) => ['--exclude', tag]);
  try {
    const tag = git(
      'describe',
      '--tags',
      '--abbrev=0',
      '--match',
      STABLE_TAG,
      '--exclude',
      'v*-*',
      ...skip,
      to,
    );
    return tag.trim().slice(1) || null;
  } catch (error) {
    const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : '';
    if (NO_TAG.test(stderr)) {
      return null;
    }
    throw error;
  }
}

const TAG = /^v\d+\.\d+\.\d+$/;

/**
 * The `vX.Y.Z` tags whose GitHub Release is a prerelease: a canary of a
 * version, not the version shipped, so the next release is still that one.
 * Read through `gh`; without it (a laptop with no login) every tag counts, and
 * the run says so.
 */
export function prereleaseTags(): string[] {
  const repo = process.env.GITHUB_REPOSITORY ?? 'kromatv/kroma';
  try {
    return run('gh', [
      'api',
      `repos/${repo}/releases`,
      '--paginate',
      '--jq',
      '.[] | select(.prerelease) | .tag_name',
    ])
      .split('\n')
      .map((tag) => tag.trim())
      .filter((tag) => TAG.test(tag));
  } catch {
    console.warn('::warning::the releases could not be read; a prerelease tag counts as a release');
    return [];
  }
}

/** The full sha `ref` names. */
export const commitOf = (ref: string) => git('rev-parse', `${ref}^{commit}`).trim();

/** Every conventional commit after `since` (a tag or sha) up to `to`, oldest first. */
export function commitsSince(since: string | null, to = 'HEAD'): Commit[] {
  const range = since ? `${since}..${to}` : to;
  return git('log', '--reverse', `--format=%H${FIELD}%s${FIELD}%b${RECORD}`, range)
    .split(RECORD)
    .map((record) => record.trim().split(FIELD))
    .flatMap(([sha, subject, body]) => {
      const commit = sha && subject ? parseCommit(sha, subject, body) : null;
      return commit ? [commit] : [];
    });
}

/** Every file that differs between `since` and `to`. */
export const filesSince = (since: string, to = 'HEAD'): string[] =>
  git('diff', '--name-only', '-z', since, to).split('\0').filter(Boolean);

/** The version `server/Cargo.toml` names at `ref`. */
export function manifestVersion(ref = 'HEAD'): string {
  const version = /^version\s*=\s*"([^"]+)"/m.exec(git('show', `${ref}:server/Cargo.toml`))?.[1];
  if (!version) {
    throw new Error(`server/Cargo.toml carries no version at ${ref}`);
  }
  return version;
}

/** The range a release at `to` covers, and the version it makes. */
export interface Heading {
  last: string | null;
  commits: Commit[];
  version: string | null;
}

/**
 * Where `to` is heading: what its commits make, the last release when none is
 * releasable, or null with no release at all. The version `server/Cargo.toml`
 * names is a floor, which is how a number the commits would not make is
 * chosen. One definition for the candidate, the changelog and the notes.
 */
export function heading(to = 'HEAD', exclude?: string): Heading {
  const last = lastStable(to, exclude, prereleaseTags());
  const commits = commitsSince(last ? `v${last}` : null, to);
  const version = last ? highest(nextVersion(last, commits) ?? last, manifestVersion(to)) : null;
  return { last, commits, version };
}
