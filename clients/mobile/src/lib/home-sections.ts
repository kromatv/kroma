import { type RowEntry, sectionRows, type ShapedSection, type TitleTarget } from '@kromatv/app';
import type { CardSection, SectionLayout, SectionLayoutRequest } from '@kromatv/client/media';
import { entryId, entryTitle, type HomeEntry } from '@kromatv/core';
import type { TitleFilter } from './home-filter';

/** Every layout this app draws for anybody, as it names them to the server. */
export const HOME_LAYOUTS: readonly SectionLayoutRequest[] = [
  'hero',
  'spotlight',
  'ranked',
  'wide',
];

const MY_LIST_SECTION = 'my-list';

/** One section of the home, narrowed to what the filter leaves of it. */
export interface HomeRow extends ShapedSection {
  id: string;
  layout: SectionLayout;
  entries: RowEntry[];
}

interface HomePlan {
  hero: HomeRow | null;
  rows: HomeRow[];
}

/** The screen a title opens on: a film's item page, a show's show page. */
export function titleRoute({ type, id }: TitleTarget): string {
  return type === 'movie' ? `/item/${id}` : `/show/${id}`;
}

/** The page a tap on a title opens. */
export function entryRoute(entry: HomeEntry): string {
  return titleRoute({ type: entry.type, id: entryId(entry) });
}

const passes = (entry: HomeEntry, filter: TitleFilter) => filter === null || entry.type === filter;

function narrowed(section: CardSection, filter: TitleFilter): HomeRow {
  const entries = sectionRows(section).filter(({ entry }) => passes(entry, filter));
  return {
    id: section.id,
    title: section.title,
    reason: section.reason ?? null,
    layout: section.layout,
    lead: section.lead ?? null,
    entries,
  };
}

/** The home under a filter: `hero` is the first hero section the filter leaves
 *  a title in, `rows` everything else in the server's order. A section the
 *  filter empties is left out whatever its layout. */
export function planHome(sections: readonly CardSection[], filter: TitleFilter): HomePlan {
  const drawn = sections
    .map((section) => narrowed(section, filter))
    .filter((row) => row.entries.length > 0);
  const hero = drawn.find((row) => row.layout === 'hero') ?? null;
  return { hero, rows: drawn.filter((row) => row !== hero) };
}

/** Whether the server composed what the page opens on. An older server sends
 *  no hero section, and the single featured title stands in for it. */
export function servesHero(sections: readonly CardSection[]): boolean {
  return sections.some((section) => section.layout === 'hero');
}

/** What an older server's home opens on: its one featured title, unless the
 *  filter is for the other type. */
export function featuredFallback(
  pick: HomeEntry | null | undefined,
  filter: TitleFilter,
): HomeEntry | null {
  return pick && passes(pick, filter) ? pick : null;
}

/** That one title as a row of its own, with nothing said about it. */
export const featuredRow = (entry: HomeEntry | null): Pick<HomeRow, 'title' | 'entries'> | null =>
  entry && { title: entryTitle(entry), entries: [{ entry, rank: 1, note: null }] };

/** Whether the saved titles are this app's to assemble: only for a server that
 *  sends no section of them, a filter emptying that section notwithstanding. */
export function drawsClientMyList(sections: readonly CardSection[]): boolean {
  return sections.every((section) => section.id !== MY_LIST_SECTION);
}
