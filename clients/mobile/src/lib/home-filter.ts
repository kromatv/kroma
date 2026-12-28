import type {
  ContinueItem,
  MediaCard,
  MediaItem,
  SectionItem,
  ShowCard,
} from '@kromatv/client/media';

/** What the home feed is narrowed to, or null for the whole catalogue. */
export type TitleFilter = 'movie' | 'show' | null;

/** The filter a route carries, or none for anything else. */
export function titleFilterOf(param: string | undefined): TitleFilter {
  return param === 'movie' || param === 'show' ? param : null;
}

/** Whether a card is a series', told from a film's by its seasons. */
export function isShow(entry: MediaCard | ShowCard): entry is ShowCard {
  return 'seasonCount' in entry;
}

/** The films alone, or the series alone, of a list that mixes them. */
export function titlesOf<T extends MediaCard | ShowCard>(
  entries: readonly T[],
  filter: TitleFilter,
) {
  return entries.filter((entry) => filter === null || isShow(entry) === (filter === 'show'));
}

const RESUME_KIND: Record<'movie' | 'show', MediaItem['kind']> = {
  movie: 'movie',
  show: 'episode',
};

/** A rail narrowed to one type, or the rail itself when there is no filter. An
 *  empty result is the caller's cue to drop the rail rather than draw a heading
 *  over nothing. */
export function filterEntries(entries: SectionItem[], filter: TitleFilter): SectionItem[] {
  if (filter === null) {
    return entries;
  }
  return entries.filter((entry) => entry.type === filter);
}

/** The resume rail narrowed the same way. An episode counts toward its series;
 *  a loose video belongs to neither type and falls out of both. */
export function filterResume(entries: ContinueItem[], filter: TitleFilter): ContinueItem[] {
  if (filter === null) {
    return entries;
  }
  return entries.filter((entry) => entry.item.kind === RESUME_KIND[filter]);
}
