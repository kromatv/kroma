import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { decideSource, downloadCopyCodecs, streamingVideoCodecs } from '#mobile/player/caps';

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
  const { direct, aacMaster } = decideSource(item);
  if (direct && audioIndex === 0) {
    return null;
  }
  return media.hlsMasterUrl(item.id, aacMaster, startSec, audioIndex, {
    videoCodecs: streamingVideoCodecs(),
    copyCodecs: downloadCopyCodecs(),
  });
}
