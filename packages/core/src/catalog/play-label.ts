import type { MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';

const PLAY = { alone: 'player.play', episode: 'player.playEpisode' } as const;
const RESUME = { alone: 'player.resume', episode: 'player.resumeEpisode' } as const;

/** What a play button starts, and whether it goes on from where the viewer left it. */
export interface PlayTarget {
  item: Pick<MediaItem, 'season' | 'episode'>;
  resume: boolean;
}

/** What a play button says: the episode it starts or resumes, by number, or the verb alone
 *  for a film and for an episode with no number. */
export function playLabel(t: Translate, { item, resume }: PlayTarget): string {
  const { season, episode } = item;
  const says = resume ? RESUME : PLAY;
  return season === null || episode === null ? t(says.alone) : t(says.episode, { season, episode });
}
