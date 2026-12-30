import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback, useState } from 'react';
import { isTurnedOn } from './device-switch';

/** The setting of this phone kept under `key`, for a switch. */
export function useDeviceSwitch(key: string) {
  const store = useDeviceStore();
  const [isOn, setIsOn] = useState(() => isTurnedOn(store, key));
  const change = useCallback(
    (next: boolean) => {
      setIsOn(next);
      if (next) {
        store?.setItem(key, '1');
      } else {
        store?.removeItem(key);
      }
    },
    [store, key],
  );
  return { isOn, change };
}
