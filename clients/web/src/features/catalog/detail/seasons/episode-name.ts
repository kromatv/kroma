import type { MediaItem } from '@kromatv/client/media';

type Named = Pick<MediaItem, 'title' | 'episodeTitle' | 'season' | 'episode'>;

const padded = (number: number) => String(number).padStart(2, '0');

export const episodeName = ({ episodeTitle, title }: Named): string => episodeTitle ?? title;

/** The episode's name after its place in the show, "S01E02 · Pilot", or alone
 * when that place is not known. */
export function placedName(item: Named): string {
  const { season, episode } = item;
  if (season == null || episode == null) {
    return episodeName(item);
  }
  return `S${padded(season)}E${padded(episode)} · ${episodeName(item)}`;
}
