import type { MediaItem } from '@kromatv/client/media';
import { episodeTag } from '@kromatv/core';

/** The line over an episode's title on its own page: its series and its
 *  number. A film has none. */
export function episodeContext(media: MediaItem): string | undefined {
  if (media.kind !== 'episode' || !media.showTitle) {
    return undefined;
  }
  return [media.showTitle, episodeTag(media)].filter(Boolean).join(' · ');
}

/** An episode as its series page names it: its own title, or its file's when it
 *  has none. */
export const episodeName = ({ episodeTitle, title }: MediaItem): string => episodeTitle ?? title;
