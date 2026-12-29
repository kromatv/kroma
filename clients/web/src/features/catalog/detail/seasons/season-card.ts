import { episodeTally } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { isOpen, type ViewedSeason } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';

/** What a season's card can say: nothing of it is here, some of it is, or it
 * cannot be asked for. */
export type SeasonCardTone = 'normal' | 'partial' | 'locked';

/** Whether some of `season` is on disk but not all. */
export const isPartial = (season: TitleSeason): boolean =>
  !season.available && season.episodesAvailable > 0;

export function seasonCardTone({ season, canRequest }: ViewedSeason): SeasonCardTone {
  if (!canRequest || !isOpen(season)) {
    return 'locked';
  }
  return isPartial(season) ? 'partial' : 'normal';
}

/** How many episodes the season has, or how many of them are on disk. */
export function episodesLabel(t: Translate, season: TitleSeason): string {
  const { available, episodeCount, episodesAvailable } = season;
  return episodeTally(t, {
    held: available ? episodeCount : episodesAvailable,
    total: episodeCount,
  });
}
