import type { MediaItem } from '@kromatv/client/media';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback } from 'react';
import { isHeld } from '../smaller/held';
import { keepLineSpeed } from './line';
import type { PaceMeter } from './pace-meter';

/** Remembers how fast a title that just reached the phone came. A smaller one
 * is not counted: the server's work sets its speed, not the line. */
export function useLineMeasured(pace: PaceMeter): (item: MediaItem) => void {
  const store = useDeviceStore();
  return useCallback(
    (item: MediaItem) => {
      const speed = pace.average();
      if (speed && !isHeld(store, item.id)) {
        void keepLineSpeed(store, speed);
      }
    },
    [pace, store],
  );
}
