// The browser targets' half of the remote (Tizen / webOS / desktop).
//
// Directional movement is NOT here any more: the spatial navigator owns it, on
// every target at once, so a browser TV and an Apple TV now move focus by the
// same rules instead of by two engines that drifted apart (see lib/focus-remote
// and lib/focus-scope). What is left is the part the navigator has no opinion
// about - Back, the transport keys, and swallowing a held OK's auto-repeats so
// one long press cannot fire a control dozens of times.

import { useEffect, useRef } from 'react';
import { dispatchRemoteKey, registerTvMediaKeys } from '#ui/lib/keys/remote-keys';
import { type BackSlot, holdBackSlot, isNewestBackSlot, offerBack } from './back-order';
import type { FocusNavHandlers } from './focus-types';
import { useNewScreen } from './new-screen.hook';

function inTextField(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
}

function backFrom(slot: BackSlot, ev: KeyboardEvent): false | undefined {
  if (!isNewestBackSlot(slot) || ev.defaultPrevented) {
    return false;
  }
  if (ev.key === 'Backspace' && inTextField()) {
    return false;
  }
  return offerBack();
}

export function useFocusNav({ onBack, onPlayPause, resetKey }: FocusNavHandlers): void {
  useNewScreen(resetKey);
  const slot = useRef<BackSlot>({ onBack: undefined });
  useEffect(() => holdBackSlot(slot.current), []);
  useEffect(() => {
    slot.current.onBack = onBack;
    registerTvMediaKeys();
    // Media keys keep their native default (no preventDefault): handlers that
    // return `false` are treated as "not handled" by dispatchRemoteKey.
    const media = () => {
      onPlayPause?.();
      return false as const;
    };

    const onKey = (e: KeyboardEvent) => {
      dispatchRemoteKey(
        e,
        {
          Back: (ev) => backFrom(slot.current, ev),
          Play: media,
          Pause: media,
          PlayPause: media,
          // Directions and OK belong to the navigator, which listens on the same
          // document. Declared as "not handled" so the field below keeps its
          // cursor keys and nothing is preventDefaulted out from under it.
          Up: () => false as const,
          Down: () => false as const,
          Left: () => false as const,
          Right: () => false as const,
          Enter: () => false as const,
        },
        // A held OK auto-repeats; `ignoreRepeat` preventDefaults those, which
        // stops the browser from re-activating the button on every repeat.
        { ignoreRepeat: ['Enter'] },
      );
    };

    window.addEventListener('keydown', onKey);

    // No hover-focus: the amber ring moves on D-pad / arrow keys only (a mouse
    // still clicks natively, and clicking focuses the control). Cursor-follow
    // focus fights physical typing and makes the ring jitter across the
    // on-screen keyboard.
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onBack, onPlayPause]);
}
