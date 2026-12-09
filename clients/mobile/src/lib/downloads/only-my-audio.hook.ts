import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback, useState } from 'react';
import { keepsOnlyMyAudio, ONLY_MY_AUDIO } from './audio-choice';

/** The device setting behind {@link keepsOnlyMyAudio}, for a switch. */
export function useOnlyMyAudio() {
  const store = useDeviceStore();
  const [onlyMine, setOnlyMine] = useState(() => keepsOnlyMyAudio(store));
  const change = useCallback(
    (next: boolean) => {
      setOnlyMine(next);
      if (next) {
        store?.setItem(ONLY_MY_AUDIO, '1');
      } else {
        store?.removeItem(ONLY_MY_AUDIO);
      }
    },
    [store],
  );
  return { onlyMine, change };
}
