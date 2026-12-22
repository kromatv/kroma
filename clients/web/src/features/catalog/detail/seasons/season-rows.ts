import type { MediaItem } from '@kromatv/client/media';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';

export interface ViewedSeason {
  season: TitleSeason;
  canRequest: boolean;
}

/** One line of a season: an episode on disk, or `null` for one it lacks. */
export interface SeasonRow {
  number: number;
  held: MediaItem | null;
}

/** Whether part of `season` is missing and nobody has asked for it whole. */
export const isOpen = (season: TitleSeason): boolean => !season.available && !season.requested;

const listsGaps = ({ season, canRequest }: ViewedSeason) =>
  canRequest && !season.available && season.episodeCount > 0;

/** The lines of a season in order. Its gaps are listed only to a viewer who can
 * ask for them, and only once TMDB says how many episodes there are. */
export function seasonRows(viewed: ViewedSeason): SeasonRow[] {
  const held = new Map<number, MediaItem>();
  for (const item of viewed.season.episodes) {
    if (item.episode != null) {
      held.set(item.episode, item);
    }
  }
  const numbers = new Set(held.keys());
  if (listsGaps(viewed)) {
    for (let number = 1; number <= viewed.season.episodeCount; number++) {
      numbers.add(number);
    }
  }
  return [...numbers]
    .sort((a, b) => a - b)
    .map((number) => ({ number, held: held.get(number) ?? null }));
}

/** How many episodes the line over the list counts: every one when the gaps are
 * listed, those on disk otherwise. */
export const countedEpisodes = (viewed: ViewedSeason): number =>
  listsGaps(viewed) ? viewed.season.episodeCount : viewed.season.episodes.length;
