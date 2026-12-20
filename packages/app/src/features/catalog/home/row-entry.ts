import type { CardSection } from '@kromatv/client/media';
import { entryId, entryTitle, type HomeEntry } from '@kromatv/core';
import type { HeldTitle, TitleTarget } from '#app/shared/platform/app-platform';

/** A title of a row: `rank` is its place in the server's section from 1, kept through a filter. */
export interface RowEntry {
  entry: HomeEntry;
  rank: number;
  note: string | null;
}

/** Every title of `section` in the server's order, each with its rank and note. */
export function sectionRows(section: CardSection): RowEntry[] {
  return section.items.map((entry, index) => ({
    entry,
    rank: index + 1,
    note: section.notes[entryId(entry)] ?? null,
  }));
}

export const titleTarget = (entry: HomeEntry): TitleTarget => ({
  type: entry.type,
  id: entryId(entry),
});

export const heldPage = (entry: HomeEntry): HeldTitle =>
  entry.type === 'movie'
    ? { kind: 'movie', id: entry.item.id, name: entryTitle(entry) }
    : { kind: 'show', id: entry.show.id, name: entryTitle(entry) };
