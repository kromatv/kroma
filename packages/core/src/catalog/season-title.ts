import type { Season } from '@kromatv/client/media';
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

/** What a season's poster says under its art: `title` as `seasonTitle` names
 * it, and below it the number beside the `episodes` count ("Season 1 · 8
 * episodes"), or the count alone when the number is already the title. */
export function seasonCaption(
  t: Translate,
  season: Pick<Season, 'number' | 'name'>,
  episodes: number,
): { title: string; overline: string } {
  const { title, number } = seasonTitle(t, season);
  const count = t('content.episodeCount', { count: episodes });
  return { title, overline: number ? `${number} · ${count}` : count };
}
