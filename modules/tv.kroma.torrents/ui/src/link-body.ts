import type { LinkBody } from './api.gen';
import type { MatchCandidateView } from './schemas';

/** The season and the episode a download is filed under. */
export interface LinkNumbers {
  season: number;
  episode: number;
}

/** What pins `candidate` on a download of this `kind`: a film takes no number,
 *  a season no episode. */
export function linkBody(
  kind: string,
  { tmdbId, title, year }: MatchCandidateView,
  { season, episode }: LinkNumbers,
): LinkBody {
  return {
    kind,
    tmdbId,
    title,
    year,
    season: kind === 'movie' ? null : season,
    episodes: kind === 'episode' ? [episode] : null,
  };
}
