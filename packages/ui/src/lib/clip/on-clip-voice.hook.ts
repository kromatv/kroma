import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from 'react';
import { isClipHeard, onClipVoice } from './clip-voice';

/** Calls `turned` when a preview clip starts to be heard, and when none is any
 *  more. Never on the way out of a page, which has its own way to go quiet. */
export function useOnClipVoice(turned: () => void): void {
  const heard = useSyncExternalStore(onClipVoice, isClipHeard, isClipHeard);
  const known = useRef(false);
  const tell = useEffectEvent(turned);
  useEffect(() => {
    if (known.current !== heard) {
      known.current = heard;
      tell();
    }
  }, [heard]);
}
