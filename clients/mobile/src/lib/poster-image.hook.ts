import type { MediaItem } from '@kromatv/client/media';
import { hashString } from '@kromatv/core';
import type { PicturedActivity } from '@kromatv/widgets/activities';
import { useClient } from '#mobile/lib/session';

const POSTER_WIDTH = 160;

/** The poster of `item` as a Live Activity takes it, or null for a title without one. */
export function usePosterImage(item: MediaItem | undefined): PicturedActivity['picture'] {
  const { artwork } = useClient().media;
  const url = item && artwork.posterFor(item, POSTER_WIDTH);
  return url ? { url, file: hashString(url).toString(36) } : null;
}
