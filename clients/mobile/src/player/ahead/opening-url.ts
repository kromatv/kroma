import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import {
  downloadCopyCodecs,
  opensAsFile,
  soundNeedsAac,
  streamingVideoCodecs,
} from '#mobile/player/caps';

interface Opening {
  startSec: number;
  audioIndex: number;
}

/** Where the player would open `item`, null for a title that plays from its own
 * file. */
export function openingUrl(
  { media }: Pick<KromaClient, 'media'>,
  item: MediaItem,
  { startSec, audioIndex }: Opening,
): string | null {
  if (audioIndex === 0 && opensAsFile(item)) {
    return null;
  }
  return media.hlsMasterUrl(item.id, soundNeedsAac(item, audioIndex), startSec, audioIndex, {
    videoCodecs: streamingVideoCodecs(),
    copyCodecs: downloadCopyCodecs(),
  });
}
