import type { MediaItem } from '@kromatv/client/media';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

/** A title the library holds, by its library id, with what Play starts. */
export interface HeldTitle {
  id: string;
  playable: MediaItem;
}

/** The part of `view` on disk, or null while there is nothing of it to play. */
export function heldTitle({
  localId,
  playable,
}: Pick<TitleView, 'localId' | 'playable'>): HeldTitle | null {
  return localId != null && playable ? { id: localId, playable } : null;
}
