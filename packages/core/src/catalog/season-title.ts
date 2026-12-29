import type { MediaItem, Season } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';

/** How a season is named on screen: `title` is its own name, else "Season 2"
 * in the reader's language, and `number` is "Season 2" when its own name took
 * the title, to stand beside it. */
export interface SeasonTitle {
  title: string;
  number: string | null;
}

/** What `season` is called, by its own name first (LIB-103). */
export function seasonTitle(t: Translate, season: Pick<Season, 'number' | 'name'>): SeasonTitle {
  const number = t('content.season', { number: season.number });
  return season.name ? { title: season.name, number } : { title: number, number: null };
}

/** `season` on one line: "Season 1 · Book One: Water", or "Season 1" alone. */
export function seasonLabel(t: Translate, season: Pick<Season, 'number' | 'name'>): string {
  const { title, number } = seasonTitle(t, season);
  return number ? `${number} · ${title}` : title;
}

/** How many episodes a season has, in words: "4 of 9 episodes" while the server holds only some of
 * them, and "Not out yet" for one announced with none. */
export function episodeTally(
  t: Translate,
  { held, total }: Readonly<{ held: number; total: number }>,
): string {
  if (total === 0) {
    return t('content.seasonNotOut');
  }
  return held > 0 && held < total
    ? t('discover.episodesPartial', { have: String(held), total: String(total) })
    : t('content.episodeCount', { count: total });
}

/** What a season's poster says under its art: `title` as `seasonTitle` names
 * it, and below it the number beside its `tally` of episodes ("Season 1 · 8
 * episodes"), or the tally alone when the number is already the title. */
export function seasonCaption(
  t: Translate,
  season: Pick<Season, 'number' | 'name'>,
  tally: string,
): { title: string; overline: string } {
  const { title, number } = seasonTitle(t, season);
  return { title, overline: number ? `${number} · ${tally}` : tally };
}

/** Where an episode stands in its series, in words: "Season 1, episode 5", or "Episode 5" for one
 * whose season nobody knows. Null for a title with no number. */
export function episodePlace(
  t: Translate,
  { season, episode }: Pick<MediaItem, 'season' | 'episode'>,
): string | null {
  if (episode === null) {
    return null;
  }
  return season === null
    ? t('content.episodeN', { n: episode })
    : t('content.seasonEpisode', { season, episode });
}
