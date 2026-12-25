// Wiring the remote into the spatial navigator, on the browser targets, where
// it arrives as ordinary key events on the document.

import { usePerfSampler } from '../perf/perf-provider.component';
import { useCapturedKeys } from '../keys/captured-keys.hook';
import { CODES, KEYS, legacyCode, TAB_CODE } from '../keys/remote-transport.web';

/** A screen records its own remote latency through its app's sampler. */
export function useRemoteBridge(on = true): void {
  const perf = usePerfSampler();
  useCapturedKeys(
    (event) => {
      if (
        KEYS[event.key] ||
        CODES[legacyCode(event)] ||
        event.key === 'Tab' ||
        legacyCode(event) === TAB_CODE
      ) {
        perf?.markPress();
      }
    },
    { listening: on && perf !== null },
  );
}

/** Nothing to subscribe to: a browser shell already reads its hardware keyboard
 * from `document` (see @kromatv/tv's `usePhysicalTyping`). Kept so the on-screen
 * keyboard can call the same hook on every target. */
export function useHardwareKeys(_handle: (key: string) => void): void {
  // Intentionally empty.
}
