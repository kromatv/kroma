import { type StoryboardTile, useStoryboard } from '@kromatv/ui';
import { useClient } from '#mobile/lib/session';
import { PREVIEW_WIDTH } from './scrub-geometry';
import type { PlayedSource } from './use-playback.hook';

function keptSheet({ localUri, offline }: Pick<PlayedSource, 'localUri' | 'offline'>) {
  if (offline?.storyboard) {
    const { manifest, spritePath } = offline.storyboard;
    return { manifest, url: spritePath };
  }
  return localUri ? null : undefined;
}

/** The pictures of a title for its scrub bar, from its download when it has
 *  one. Nothing is asked of the server for a title played from this phone. */
export function useScrubTiles({
  item,
  ...local
}: Pick<PlayedSource, 'item' | 'localUri' | 'offline'>): (absSec: number) => StoryboardTile | null {
  const { tile } = useStoryboard(useClient(), item.id, { kept: keptSheet(local) });
  return (absSec) => tile(absSec, PREVIEW_WIDTH);
}
