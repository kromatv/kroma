import type { MediaItem } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback } from 'react';
import { useSession } from '#mobile/lib/session';
import { useIsTaken } from './ahead/taken.hook';
import { keepsOnlyMyAudio, keptAudio, smallestAudio } from './audio-choice';
import { isHeld } from './smaller/held';
import type { TransferOrder } from './transfer-order';

/** What a title is downloaded with, in the size it was asked for on this phone:
 * a full download keeps only the profile's audio language when the viewer asked
 * for that on this device, every track otherwise, and a smaller one always
 * keeps the least it can. A title the phone takes by itself waits for Wi-Fi.
 * With `parallelDownloads` on, several connections may carry it. */
export function useDownloadOrder(): (
  item: MediaItem,
  size?: TransferOrder['size'],
) => TransferOrder {
  const store = useDeviceStore();
  const { user } = useSession();
  const language = user?.audioLanguage ?? null;
  const isTaken = useIsTaken();
  const inLanes = useFlag('parallelDownloads');
  return useCallback(
    (item: MediaItem, size = isHeld(store, item.id) ? ('small' as const) : undefined) => {
      const lanes = inLanes ? ({ lanes: true } as const) : null;
      if (size) {
        return { item, audio: smallestAudio(item, language), size, ...lanes };
      }
      const audio = keepsOnlyMyAudio(store) ? keptAudio(item, language) : null;
      const waits = isTaken(item.id) ? ({ wifiOnly: true } as const) : null;
      return { item, audio, ...waits, ...lanes };
    },
    [store, language, isTaken, inLanes],
  );
}
