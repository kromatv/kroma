import { compareRaw, parse } from '@kromatv/registry';

/** One commit as `git log` gives it: the squash title, then its body. */
export interface CommitMessage {
  subject: string;
  body: string;
}

type Bump = 'major' | 'minor' | 'patch';

const TYPE = /^(?<type>[a-z]+)(?:\([^()]+\))?(?<bang>!)?: /;
const BREAKING = /^BREAKING[ -]CHANGE: /m;

function isBreaking(commit: CommitMessage): boolean {
  return TYPE.exec(commit.subject.trim())?.groups?.bang === '!' || BREAKING.test(commit.body);
}

function isFeature(commit: CommitMessage): boolean {
  return TYPE.exec(commit.subject.trim())?.groups?.type === 'feat';
}

function bumpBelowOne(commits: readonly CommitMessage[]): Bump {
  return commits.some(isBreaking) ? 'minor' : 'patch';
}

function bumpFromOne(commits: readonly CommitMessage[]): Bump {
  if (commits.some(isBreaking)) {
    return 'major';
  }
  return commits.some(isFeature) ? 'minor' : 'patch';
}

/**
 * The version a module whose bundle moved is released as, from the one
 * published and the commits that touched it since. Below 1.0 a breaking change
 * (`!` or a `BREAKING CHANGE:` footer) bumps the minor and anything else the
 * patch, so a `^0.4.0` range keeps holding; from 1.0 on it is semver. A bundle
 * that moved with no commit of its own, through a crate it links, takes a patch.
 */
export function nextVersion(published: string, commits: readonly CommitMessage[]): string {
  const at = parse(published);
  if (!at || at.prerelease.length > 0) {
    throw new Error(
      `${published} is not x.y.z, so the next version cannot be worked out: write it in module.json`,
    );
  }
  const bump = at.major === 0 ? bumpBelowOne(commits) : bumpFromOne(commits);
  if (bump === 'major') {
    return `${at.major + 1}.0.0`;
  }
  return bump === 'minor'
    ? `${at.major}.${at.minor + 1}.0`
    : `${at.major}.${at.minor}.${at.patch + 1}`;
}

/** The version a build starts from: the published one, unless `module.json`
 *  already names a later one by hand. */
export function startingVersion(authored: string, published: string | undefined): string {
  if (published === undefined || !parse(published)) {
    return authored;
  }
  return compareRaw(authored, published) > 0 ? authored : published;
}
