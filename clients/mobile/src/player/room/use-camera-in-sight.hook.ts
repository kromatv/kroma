import type { HeardCall } from '@kromatv/core/react';
import { useEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

/** Turns the person's camera in `call` off when they leave the app, where a
 *  phone stops it and the others would see a frozen face, and on again when
 *  they come back. One they turned off themselves stays off. */
export function useCameraInSight(call: HeardCall | null): void {
  useEffect(() => {
    if (!call) {
      return undefined;
    }
    let left = false;
    const heed = (now: AppStateStatus) => {
      if (now === 'background' && call.snapshot().camera === 'on') {
        left = true;
        call.hide();
      } else if (now === 'active' && left) {
        left = false;
        void call.show();
      }
    };
    const subscription = AppState.addEventListener('change', heed);
    return () => subscription.remove();
  }, [call]);
}
