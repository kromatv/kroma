import type { CardSection, SectionArrival, SectionLead } from '@kromatv/client/media';
import { entryId, entryTitle, type HomeEntry } from '@kromatv/core';
import type { HeldTitle, TitleTarget } from '#app/shared/platform/app-platform';

/** A title of a row: `rank` is its place in the server's section from 1, kept through a filter. */
export interface RowEntry {
  entry: HomeEntry;
  rank: number;
  note: string | null;
  /** The episodes a show gained, in a section of new ones. */
  arrival?: SectionArrival;
}

/** A section as a shape draws it: `lead` is the title or the person it starts from. */
export interface ShapedSection {
  title: string;
  reason: string | null;
  lead: SectionLead | null;
  entries: readonly RowEntry[];
}

/** Every title of `section` in the server's order, each with its rank and note. */
export function sectionRows(section: CardSection): RowEntry[] {
  return section.items.map((entry, index) => ({
    entry,
    rank: index + 1,
    note: section.notes[entryId(entry)] ?? null,
    arrival: section.arrivals[entryId(entry)],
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
