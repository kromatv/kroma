import type { MediaItem } from '@kromatv/client/media';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback } from 'react';
import { useSession } from '#mobile/lib/session';
import { keepsOnlyMyAudio, keptAudio, smallestAudio } from './audio-choice';
import { isHeld } from './smaller/held';
import type { TransferOrder } from './transfer-order';

/** What a title is downloaded with, in the size it was asked for on this phone:
 * a full download keeps only the profile's audio language when the viewer asked
 * for that on this device, every track otherwise, and a smaller one always
 * keeps the least it can. */
export function useDownloadOrder(): (
  item: MediaItem,
  size?: TransferOrder['size'],
) => TransferOrder {
  const store = useDeviceStore();
  const { user } = useSession();
  const language = user?.audioLanguage ?? null;
  return useCallback(
    (item: MediaItem, size = isHeld(store, item.id) ? ('small' as const) : undefined) => {
      if (size) {
        return { item, audio: smallestAudio(item, language), size };
      }
      return { item, audio: keepsOnlyMyAudio(store) ? keptAudio(item, language) : null };
    },
    [store, language],
  );
}
