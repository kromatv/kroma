import { langName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { runtimeText, type TitleView, tmdbMetaLine } from '#web/shared/lib/catalog/title-view';

const GENRES_NAMED = 3;

const joined = (facts: readonly (string | null)[]) => facts.filter(Boolean).join(' · ');

const episodesOf = (season: TitleSeason) => season.episodes.length || season.episodeCount;

/** The line above the title: its first genres, or what kind of title it is. */
export function overline(t: Translate, { genres, kind }: TitleView): string {
  if (genres.length > 0) {
    return joined(genres.slice(0, GENRES_NAMED));
  }
  return t(kind === 'show' ? 'content.series' : 'content.film');
}

function showLine(t: Translate, { year, seasons, runtimeMin }: TitleView): string {
  const episodes = seasons.reduce((count, season) => count + episodesOf(season), 0);
  return joined([
    year ? String(year) : null,
    t('content.seasonCount', { count: seasons.length }),
    t('content.episodeCount', { count: episodes }),
    runtimeText(t, runtimeMin),
  ]);
}

/** The facts under the title: when it came out, how long it is, and the
 * language a film on disk is heard in or how many episodes a show has. */
export function factLine(t: Translate, view: TitleView): string {
  if (view.kind === 'show') {
    return showLine(t, view);
  }
  return joined([
    tmdbMetaLine(t, view.year, view.runtimeMin),
    langName(t, view.playable?.audio?.language),
  ]);
}
