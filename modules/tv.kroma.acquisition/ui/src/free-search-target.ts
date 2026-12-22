// What a free search is hunting for. A season turns it into a TV search, so an
// indexer answers from its TV categories instead of its film ones: a number the
// target does not ask for must never travel.

import { unitTag } from './unit-tag';

/** What the search is after, in the order the form offers them. */
export const FREE_TARGETS = ['movie', 'season', 'episode'] as const;
export type FreeTarget = (typeof FREE_TARGETS)[number];

/** A free search as its form holds it. The numbers stay text: an empty box is
 * "no number", which a number cannot say. */
export interface FreeSearch {
  query: string;
  target: FreeTarget;
  season: string;
  episode: string;
}

/** The target a request opens on. A film asks about films; a show is most often
 * hunted a season at a time, which is also the shape a pack comes in. */
export function defaultTarget(kind: 'movie' | 'show'): FreeTarget {
  return kind === 'movie' ? 'movie' : 'season';
}

export function needsSeason(target: FreeTarget): boolean {
  return target !== 'movie';
}

export function needsEpisode(target: FreeTarget): boolean {
  return target === 'episode';
}

// Season 0 is real (the specials), so only a negative or an unreadable value is
// no number.
function numberOrNull(value: string): number | null {
  const n = Number.parseInt(value.trim(), 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** The season and episode the search will carry: only what its target asks
 * for, whatever an earlier target left in the boxes. */
export function scopeOf({ target, season, episode }: FreeSearch): {
  season: number | null;
  episode: number | null;
} {
  return {
    season: needsSeason(target) ? numberOrNull(season) : null,
    episode: needsEpisode(target) ? numberOrNull(episode) : null,
  };
}

/** What the indexers will be asked, e.g. `Alien: Earth S01E06`. Empty when
 * there is nothing to search for yet. */
export function queryPreview(search: FreeSearch): string {
  const text = search.query.trim();
  const { season, episode } = scopeOf(search);
  if (!text || season === null) {
    return text;
  }
  return `${text} ${unitTag(season, episode)}`;
}

/** Whether the form can be submitted: some text, and the numbers the target
 * needs. A season search with no season is a film search wearing a label. */
export function canSearch(search: FreeSearch): boolean {
  const { season, episode } = scopeOf(search);
  return (
    search.query.trim() !== '' &&
    (season !== null || !needsSeason(search.target)) &&
    (episode !== null || !needsEpisode(search.target))
  );
}
