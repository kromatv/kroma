// The episode selection on a show's page, keyed `"<season>-<episode>"`. The
// season switcher clears it, so what the request bar counts is always what the
// screen is showing.

import type { EpisodeRef } from '@kromatv/client/requests';

export const epKey = (season: number, episode: number) => `${season}-${episode}`;

export function toggle(prev: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(prev);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.add(key);
  }
  return next;
}

const count = (half: string) => (half === '' ? Number.NaN : Number(half));

function episodeRef(key: string): EpisodeRef[] {
  const [season, episode] = key.split('-').map(count);
  if (season === undefined || episode === undefined) {
    return [];
  }
  const real = Number.isInteger(season) && Number.isInteger(episode) && episode >= 1;
  return real ? [{ season, episode }] : [];
}

/** The selection as the API wants it, ordered so a request reads season by
 * season. Malformed keys are dropped rather than sent as NaN. */
export function toEpisodeRefs(selection: ReadonlySet<string>): EpisodeRef[] {
  return [...selection]
    .flatMap(episodeRef)
    .sort((a, b) => a.season - b.season || a.episode - b.episode);
}
