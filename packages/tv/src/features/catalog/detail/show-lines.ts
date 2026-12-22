import type { Season, Show, UpNext } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';

/** The line under a series' name: its year, its seasons and its episodes. */
export function showLine(
  t: Translate,
  { year, seasonCount, episodeCount }: Pick<Show, 'year' | 'seasonCount' | 'episodeCount'>,
): string {
  const seasons = t('content.seasonCount', { count: seasonCount });
  const episodes = t('content.episodeCount', { count: episodeCount });
  return [year, seasons, episodes].filter(Boolean).join(' · ');
}

/** The episode a series' play button starts: the one the server continues
 * with, else the first of the season on screen. */
export function episodeToPlay(upNext: UpNext | null, season: Season | null): UpNext | null {
  const first = season?.episodes[0];
  return upNext ?? (first ? { item: first, resume: false } : null);
}

/** The name of that button, which says only "Play" until its episode is known. */
export function playLabel(t: Translate, next: UpNext | null): string {
  if (!next) {
    return t('player.play');
  }
  const { season, episode } = next.item;
  return t(next.resume ? 'player.resumeEpisode' : 'player.playEpisode', {
    season: season ?? 0,
    episode: episode ?? 0,
  });
}
