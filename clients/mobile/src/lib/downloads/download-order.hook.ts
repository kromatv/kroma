import type { MediaItem } from '@kromatv/client/media';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback } from 'react';
import { useSession } from '#mobile/lib/session';
import { keepsOnlyMyAudio, keptAudio } from './audio-choice';
import type { TransferOrder } from './transfer';

/** What a title is downloaded with: only the profile's audio language when the
 * viewer asked for that on this device, every track otherwise. */
export function useDownloadOrder(): (item: MediaItem) => TransferOrder {
  const store = useDeviceStore();
  const { user } = useSession();
  const language = user?.audioLanguage ?? null;
  return useCallback(
    (item: MediaItem) => ({
      item,
      audio: keepsOnlyMyAudio(store) ? keptAudio(item, language) : null,
    }),
    [store, language],
  );
}
