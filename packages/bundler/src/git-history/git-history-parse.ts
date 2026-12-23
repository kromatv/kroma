// Turning git's own output into a component's history: the parsing, the rename
// following and the grouping, with no process to spawn. `git-history-read.ts`
// runs git; everything below is pure, so it is read and tested without a
// repository.

/** One commit, as the workbench lists it. */
export interface HistoryCommit {
  sha: string;
  date: string;
  subject: string;
}

/** What one component folder or one page file has been through. The dates are
 * absent for something that exists but has never been committed, which is a
 * state of its own and not the same as knowing nothing about it. Mirrors
 * `HistoryEntry` in @kromatv/workbench; kept structural rather than imported so
 * this build-time module has no runtime dependency on the package. */
export interface HistoryEntry {
  created?: string;
  changed?: string;
  dirty: boolean;
  commits: HistoryCommit[];
}

/** Every entry the build could read, keyed by repository-relative path: a
 * component by its `*.story.mdx`, an article by its own `.page.mdx`. `shallow`
 * says the clone was truncated, in which case there are no entries at all -
 * a creation date read from half a history is a wrong one. */
export interface GitHistory {
  entries: Record<string, HistoryEntry>;
  shallow: boolean;
}

interface LogChange {
  status: string;
  path: string;
  from?: string;
}

/** One commit of `git log --name-status -z`, with the paths it touched. */
export interface LogCommit {
  sha: string;
  date: string;
  subject: string;
  changes: LogChange[];
}

/** What the working tree adds to what HEAD says: which paths carry edits that
 * are not committed, and which ones the index has already renamed - the second
 * is what keeps a moved component's history attached to it before the move is
 * committed. */
interface WorkingTree {
  renamedFrom: Map<string, string>;
  dirty: Set<string>;
  untracked: string[];
}

// Starts a commit's header in the log format below; `\x1f` separates its fields.
// Both are bytes git never writes in a path, a subject or a date.
const COMMIT_MARK = '\x01';
const FIELD_MARK = '\x1f';

/** The fields `readGitHistory` asks `git log` for, in the order `parseLog`
 * reads them back. */
export const LOG_FORMAT = `--format=${COMMIT_MARK}%h${FIELD_MARK}%aI${FIELD_MARK}%s`;

// `-z` separates records with NUL, and the header that precedes a commit's
// first status record leaves the format's own newline on its front.
const token = (raw: string): string => raw.replace(/^\n+/, '');

/** The paths in a NUL-separated list (`git ls-files -z`). */
export function splitPaths(output: string): string[] {
  return output.split('\0').filter(Boolean);
}

/** Reads `git status --porcelain -z`. A rename carries its original name as the
 * record after it, which is where a staged move's earlier life is found. */
export function parseStatus(output: string): WorkingTree {
  const renamedFrom = new Map<string, string>();
  const dirty = new Set<string>();
  const untracked: string[] = [];
  const records = output.split('\0');
  for (let at = 0; at < records.length; at += 1) {
    const record = records[at];
    if (!record) {
      continue;
    }
    const code = record.slice(0, 2);
    const path = record.slice(3);
    if (!path) {
      continue;
    }
    dirty.add(path);
    if (code === '??') {
      untracked.push(path);
    }
    if (code.includes('R') || code.includes('C')) {
      at += 1;
      const from = records[at];
      if (from) {
        renamedFrom.set(path, from);
      }
    }
  }
  return { renamedFrom, dirty, untracked };
}

function commitOf(header: string): LogCommit {
  const [sha = '', date = '', ...subject] = header.split(FIELD_MARK);
  return { sha, date, subject: subject.join(FIELD_MARK), changes: [] };
}

const MOVES = /^[RC]/;

/** Reads `git log --name-status -z` written with `LOG_FORMAT`, newest commit
 * first. A rename carries two paths, the name it had and the name it took. */
export function parseLog(output: string): LogCommit[] {
  const commits: LogCommit[] = [];
  const records = output.split('\0').map(token).values();
  const next = () => records.next().value ?? '';
  for (const record of records) {
    const commit = commits.at(-1);
    if (record.startsWith(COMMIT_MARK)) {
      commits.push(commitOf(record.slice(COMMIT_MARK.length)));
    } else if (record && commit) {
      const from = MOVES.test(record) ? next() : '';
      const path = next();
      commit.changes.push(...(path ? [{ status: record, path, ...(from ? { from } : null) }] : []));
    }
  }
  return commits;
}
