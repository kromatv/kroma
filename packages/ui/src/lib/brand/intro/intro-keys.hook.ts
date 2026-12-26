import { useEffect } from 'react';
import { useInputGate } from '#ui/lib/input/input-gate';
import { useRemoteEvents } from '#ui/lib/keys/remote-events.hook';

const SKIPS = new Set(['select', 'longSelect', 'playPause', 'play', 'pause', 'menu', 'back']);

/** Keeps the remote for the intro, where OK, Play and Back skip it. */
export function useIntroKeys(skip: () => void): void {
  const { holdInput } = useInputGate();
  useEffect(() => holdInput(), [holdInput]);
  useRemoteEvents(({ eventType }) => {
    if (SKIPS.has(eventType)) {
      skip();
    }
  });
}
