// Start before rendering: `churn` needs the commit that mounts. A clone swaps a fiber for its
// alternate, so a fiber in this tree and not in the previous one is one React has touched, and
// only there do `flags` and `alternate` mean anything.

import { type Commit, churn, components, hosts, rerenders, type Work } from './analyse';
import { type Fiber, isHost, nameOf, performedWork, type Root, walk } from './fiber';
import { onCommit, onUnmount } from './hook';

interface Result {
  /** Every commit, in order. The first is the mount. */
  commits: readonly Commit[];
  /** Components destroyed while the screen still needed them, worst first.
   * Empty is the only good answer. */
  churn: ReadonlyArray<readonly [string, number]>;
  /** Fibers that ran again after the mount. */
  rerenders: number;
  /** Every component that did work, worst first. */
  components: ReadonlyArray<readonly [string, Work]>;
  /** Host elements on screen, by type, most numerous first. */
  elements: ReadonlyArray<readonly [string, number]>;
  /** How many host elements in total. */
  elementCount: number;
}

interface Pass {
  commit: Commit;
  live: Set<Fiber>;
}

function tally(counts: Record<string, number>, name: string): void {
  counts[name] = (counts[name] ?? 0) + 1;
}

function named(fibers: Iterable<Fiber>): { fiber: Fiber; name: string }[] {
  return [...fibers].flatMap((fiber) => {
    const name = nameOf(fiber);
    return name ? [{ fiber, name }] : [];
  });
}

function censusOf(fibers: Iterable<Fiber>): Pick<Commit, 'census' | 'hosts'> {
  const census: Record<string, number> = {};
  const hostsByType: Record<string, number> = {};
  for (const { fiber, name } of named(fibers)) {
    tally(census, name);
    if (isHost(fiber)) {
      tally(hostsByType, name);
    }
  }
  return { census, hosts: hostsByType };
}

function workOf(written: readonly Fiber[]): Record<string, Work> {
  const work: Record<string, Work> = {};
  for (const { fiber, name } of named(written)) {
    work[name] ??= { mounted: 0, updated: 0 };
    work[name][fiber.alternate === null ? 'mounted' : 'updated'] += 1;
  }
  return work;
}

// A fiber of the previous tree was not written in this commit, so its flags are left over.
function readCommit(root: Root, previous: Set<Fiber>, deleted: Record<string, number>): Pass {
  const live = new Set(walk(root));
  const written = [...live].filter((fiber) => !previous.has(fiber) && performedWork(fiber));
  return {
    commit: {
      touched: written.length,
      work: workOf(written),
      ...censusOf(live),
      deleted,
    },
    live,
  };
}

/** Reads a set of commits without recording them, for a caller holding its own. */
function resultOf(commits: readonly Commit[]): Result {
  return {
    commits,
    get churn() {
      return churn(commits);
    },
    get rerenders() {
      return rerenders(commits);
    },
    get components() {
      return components(commits);
    },
    get elements() {
      return hosts(commits);
    },
    get elementCount() {
      return hosts(commits).reduce((sum, [, count]) => sum + count, 0);
    },
  };
}

/** Records every commit until `stop` is called. */
function record(): { stop: () => Result } {
  const commits: Commit[] = [];
  let previous = new Set<Fiber>();
  // React deletes fibers before it announces the commit they belong to.
  let pending: Record<string, number> = {};

  const offUnmount = onUnmount((fiber) => {
    named([fiber]).forEach(({ name }) => tally(pending, name));
  });
  const offCommit = onCommit((root) => {
    const pass = readCommit(root, previous, pending);
    pending = {};
    previous = pass.live;
    commits.push(pass.commit);
  });

  return {
    stop: () => {
      offCommit();
      offUnmount();
      return resultOf(commits);
    },
  };
}

export type { Commit, Result, Work };
export { record, resultOf };
