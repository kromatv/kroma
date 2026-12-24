import type { RequestKind, SearchScope } from '@kromatv/client/requests';
import type { JudgedFile } from './judgement-schemas';

function sharedSeason(files: readonly JudgedFile[]): number | null {
  const seasons = new Set(files.map((file) => file.season));
  const [season] = seasons;
  return seasons.size === 1 ? (season ?? null) : null;
}

function onlyEpisode([only, ...rest]: readonly JudgedFile[]): number | null {
  const episode = only?.episode ?? null;
  return rest.length === 0 && (only?.episodeEnd ?? episode) === episode ? episode : null;
}

/** The narrowest search that still covers every file under its goal: the
 *  film, one episode, the one season they share, or the whole show. */
export function upgradeScope(kind: RequestKind, files: readonly JudgedFile[]): SearchScope {
  if (kind === 'movie') {
    return { scope: 'movie' };
  }
  const below = files.filter((file) => file.belowTarget && file.season != null);
  const season = sharedSeason(below);
  if (season === null) {
    return { scope: 'all' };
  }
  const episode = onlyEpisode(below);
  return episode === null ? { scope: 'season', season } : { scope: 'episode', season, episode };
}
