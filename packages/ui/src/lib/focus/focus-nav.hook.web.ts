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
    // Media keys keep their default: `false` reads as not handled.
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
          // The navigator listens on the same document. `false` leaves the cursor keys to the
          // field below.
          Up: () => false as const,
          Down: () => false as const,
          Left: () => false as const,
          Right: () => false as const,
          Enter: () => false as const,
        },
        // Stops the browser from pressing the button again on every repeat of a held OK.
        { ignoreRepeat: ['Enter'] },
      );
    };

    window.addEventListener('keydown', onKey);

    // The ring does not follow the cursor: it would fight physical typing and jitter across the
    // on-screen keyboard.
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [onBack, onPlayPause]);
}
