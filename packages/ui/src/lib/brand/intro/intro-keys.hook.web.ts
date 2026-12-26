import { useEffect, useEffectEvent } from 'react';
import { type RemoteKey, resolveRemoteKey } from '#ui/lib/keys/remote-keys';

const SKIPS: ReadonlySet<RemoteKey> = new Set<RemoteKey>([
  'Enter',
  'Back',
  'Play',
  'Pause',
  'PlayPause',
]);
const BACK: ReadonlySet<string> = new Set(['GoBack', 'BrowserBack']);

/** Keeps the remote for the intro, where OK, Play and Back skip it. */
export function useIntroKeys(skip: () => void): void {
  const pressed = useEffectEvent((event: KeyboardEvent) => {
    const key = BACK.has(event.key) ? 'Back' : resolveRemoteKey(event);
    if (key === null) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (SKIPS.has(key)) {
      skip();
    }
  });
  useEffect(() => {
    window.addEventListener('keydown', pressed, true);
    return () => window.removeEventListener('keydown', pressed, true);
  }, []);
}
