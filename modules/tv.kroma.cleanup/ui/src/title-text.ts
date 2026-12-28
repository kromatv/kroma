import { episodeTag } from '@kromatv/core';
import type { ModuleTranslate } from '@kromatv/module-sdk';
import type { Title } from './api.gen';

type Numbered = Pick<Title, 'season' | 'episode' | 'episodeEnd'>;

/** « S01E02 », or a range for a file that holds several episodes. */
export function tagOf({ season = null, episode = null, episodeEnd }: Readonly<Numbered>): string {
  return episodeTag({ season, episode, episodeEnd });
}

/** « S01E02 · The Pilot », or what the catalog knows of it. */
export function episodeName(title: Readonly<Title>): string {
  return [tagOf(title), title.episodeTitle].filter(Boolean).join(' · ');
}

type Titled = Readonly<{ title: Title }>;

/** « 3 films and 12 episodes »: how many of each `rows` holds. */
export function amountOf(t: ModuleTranslate, rows: readonly Titled[]): string {
  const episodes = rows.filter(({ title }) => title.show).length;
  const films = rows.length - episodes;
  if (films === 0) {
    return t('content.episodeCount', { count: episodes });
  }
  const some = t('cleanup.films', { count: films });
  return episodes > 0
    ? t('cleanup.both', { films: some, episodes: t('content.episodeCount', { count: episodes }) })
    : some;
}

const seasonOf = ({ title }: Titled) => title.season ?? 0;

function seasonsOf(t: ModuleTranslate, first: Titled, rows: readonly Titled[]): string {
  const { size } = new Set(rows.map(seasonOf));
  return size > 1
    ? t('content.seasonCount', { count: size })
    : t('content.season', { number: seasonOf(first) });
}

function nameOf(title: Title): string {
  return title.show ? episodeName(title) : String(title.year ?? '');
}

/** What `rows`, one film or episodes of one show, are: the film's year, the
 *  episode's name, or how many episodes of which season. */
export function whichOf(t: ModuleTranslate, rows: readonly Titled[]): string {
  const [first, second] = rows;
  if (!first) {
    return '';
  }
  if (second) {
    return `${amountOf(t, rows)} · ${seasonsOf(t, first, rows)}`;
  }
  return nameOf(first.title);
}
