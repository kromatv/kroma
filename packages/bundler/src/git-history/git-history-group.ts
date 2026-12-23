import type { HistoryCommit, HistoryEntry } from './git-history-parse.ts';
import { push } from './pushed.ts';

const STORY = '.story.mdx';
const PAGE = '.page.mdx';

const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const stemOf = (story: string): string => nameOf(story).slice(0, -STORY.length);

function storyFor(file: string, byFolder: ReadonlyMap<string, string[]>): string | null {
  for (let folder = folderOf(file); folder; folder = folderOf(folder)) {
    const stories = byFolder.get(folder);
    if (!stories?.length) {
      continue;
    }
    const [only, ...others] = stories;
    if (only && others.length === 0) {
      return only;
    }
    const name = nameOf(file);
    return stories.find((story) => name.startsWith(`${stemOf(story)}.`)) ?? null;
  }
  return null;
}

/**
 * The files behind each thing the workbench shows, keyed the way it looks one
 * up: a component by the path of its story, an article by its own file.
 *
 * A component is its whole folder - code, stories, demos and tests - because
 * that is the unit the source link already opens and the unit a reader means by
 * "when did this change". A file belongs to the nearest story at or above it. A
 * folder with several stories in it - the foundations - splits by file name
 * instead, so `colors.test.ts` counts towards <Colors> and not towards its four
 * neighbours.
 */
export function groupFiles(files: readonly string[]): Map<string, string[]> {
  const byFolder = new Map<string, string[]>();
  for (const file of files) {
    if (file.endsWith(STORY)) {
      push(byFolder, folderOf(file), file);
    }
  }
  const groups = new Map<string, string[]>();
  for (const file of files) {
    if (file.endsWith(PAGE)) {
      push(groups, file, file);
      continue;
    }
    const story = storyFor(file, byFolder);
    if (story) {
      push(groups, story, file);
    }
  }
  return groups;
}

const newestFirst = (a: HistoryCommit, b: HistoryCommit): number =>
  Date.parse(b.date) - Date.parse(a.date);

/** What git says of the files, and how many commits an entry lists. */
export interface Told {
  readonly commits: ReadonlyMap<string, HistoryCommit[]>;
  readonly dirty: ReadonlySet<string>;
  readonly kept: number;
}

function entryOf(files: readonly string[], { commits, dirty, kept }: Told): HistoryEntry | null {
  const touching = files.flatMap((file) => commits.get(file) ?? []);
  const found = [...new Map(touching.map((commit) => [commit.sha, commit])).values()];
  found.sort(newestFirst);
  const [changed] = found;
  const created = found.at(-1);
  const edited = files.some((file) => dirty.has(file));
  if (!changed || !created) {
    return edited ? { dirty: true, commits: [] } : null;
  }
  return {
    created: created.date,
    changed: changed.date,
    dirty: edited,
    commits: found.slice(0, kept),
  };
}

/** One entry per group, dropping any git has nothing at all to say about.
 * Something committed carries its two dates; something that only exists in the
 * working tree carries none, because it has no history yet rather than an
 * unknown one. `kept` bounds the listed commits; the dates are read from the
 * whole history regardless. */
export function entriesOf(
  groups: ReadonlyMap<string, string[]>,
  told: Told,
): Record<string, HistoryEntry> {
  const entries: Record<string, HistoryEntry> = {};
  for (const [key, files] of [...groups].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const entry = entryOf(files, told);
    if (entry) {
      entries[key] = entry;
    }
  }
  return entries;
}
