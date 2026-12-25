// Read once at build time, as a deployed workbench has no git. In one pass over the log: `git log
// --follow` takes one path, and ninety components would be ninety processes.

import { git } from '../git/git.ts';
import { attribute } from './git-history-attribute.ts';
import { entriesOf, groupFiles } from './git-history-group.ts';
import {
  type GitHistory,
  LOG_FORMAT,
  parseLog,
  parseStatus,
  splitPaths,
} from './git-history-parse.ts';

export type { GitHistory, HistoryCommit, HistoryEntry } from './git-history-parse.ts';

// The dates are read from the whole history either way.
const COMMITS_KEPT = 6;

/** Where the history is read from: `repo` is any directory inside the checkout,
 * `root` the repository-relative tree whose files are scanned. */
export interface GitHistoryOptions {
  repo: string;
  root: string;
}

/** Nothing at all: what a build made from a tarball, or with no git on the
 * path, ships. */
export const NO_HISTORY: GitHistory = { entries: {}, shallow: false };

const statusArgs = (root: string) => [
  'status',
  '--porcelain',
  '-z',
  '--untracked-files=all',
  '--',
  root,
];

/**
 * A hash of everything the history is derived from: the revision, and the
 * working tree's own changes on top of it. Two cheap git calls, so a build that
 * has already extracted this revision pays them and nothing else.
 */
export async function historyFingerprint({ repo, root }: GitHistoryOptions): Promise<string> {
  const head = await git(repo, ['rev-parse', 'HEAD']);
  const status = await git(repo, statusArgs(root));
  return `${head.trim()}\n${status}`;
}

/**
 * Every component's and every article's history under `root`.
 *
 * Empty for a shallow clone, which CI often makes: the earliest commit such a
 * clone holds is not the commit a file was written in, and a creation date that
 * is merely the depth of the fetch is worse than no date at all.
 */
export async function readGitHistory({ repo, root }: GitHistoryOptions): Promise<GitHistory> {
  const shallow = (await git(repo, ['rev-parse', '--is-shallow-repository'])).trim() === 'true';
  if (shallow) {
    return { ...NO_HISTORY, shallow: true };
  }

  const tracked = splitPaths(await git(repo, ['ls-files', '-z', '--', root]));
  const working = parseStatus(await git(repo, statusArgs(root)));
  const files = [...new Set([...tracked, ...working.untracked])].sort((a, b) =>
    a.localeCompare(b, 'en'),
  );

  // A path the index has moved is looked for under the name HEAD knows.
  const targets = new Map(files.map((file) => [file, working.renamedFrom.get(file) ?? file]));
  const log = parseLog(
    await git(repo, ['log', '--no-merges', '-M', '--name-status', '-z', LOG_FORMAT]),
  );
  const commits = attribute(log, targets);
  return {
    entries: entriesOf(groupFiles(files), {
      commits,
      dirty: working.dirty,
      kept: COMMITS_KEPT,
    }),
    shallow: false,
  };
}
