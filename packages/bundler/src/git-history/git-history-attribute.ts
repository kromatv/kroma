import type { HistoryCommit, LogCommit } from './git-history-parse.ts';
import { push } from './pushed.ts';

function tracking(targets: ReadonlyMap<string, string>): Map<string, Set<string>> {
  const live = new Map<string, Set<string>>();
  for (const [now, head] of targets) {
    const held = live.get(head);
    if (held) {
      held.add(now);
    } else {
      live.set(head, new Set([now]));
    }
  }
  return live;
}

function follow(
  live: Map<string, Set<string>>,
  { from, path }: { from: string; path: string },
  holders: ReadonlySet<string>,
): void {
  live.delete(path);
  const earlier = live.get(from);
  if (earlier) {
    for (const holder of holders) {
      earlier.add(holder);
    }
  } else {
    live.set(from, new Set(holders));
  }
}

/**
 * Every commit that touched each of `targets`, oldest last, following renames.
 *
 * One pass over the whole log rather than a `git log --follow` per file, which
 * that option cannot do anyway: it takes a single path. A file is tracked under
 * the name it had at the commit being read, so a rename moves the tracking onto
 * the old name and the walk carries on into the file's earlier life.
 *
 * `targets` maps a path as it is NOW to the name HEAD knows it by, which are two
 * different things while a move sits staged in the index.
 */
export function attribute(
  commits: readonly LogCommit[],
  targets: ReadonlyMap<string, string>,
): Map<string, HistoryCommit[]> {
  const live = tracking(targets);
  const found = new Map<string, HistoryCommit[]>();
  for (const commit of commits) {
    for (const change of commit.changes) {
      const holders = live.get(change.path);
      if (!holders) {
        continue;
      }
      for (const holder of holders) {
        push(found, holder, { sha: commit.sha, date: commit.date, subject: commit.subject });
      }
      if (change.from) {
        follow(live, { from: change.from, path: change.path }, holders);
      }
    }
  }
  return found;
}
