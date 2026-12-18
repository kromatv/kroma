import { useCallback, useSyncExternalStore } from 'react';

/** The slice of an expo-video player that says whether AirPlay has the
 *  picture. The property exists on iOS alone. */
export interface AirPlaySource {
  readonly isExternalPlaybackActive?: boolean;
  addListener(event: 'isExternalPlaybackActiveChange', listener: () => void): { remove(): void };
}

function externalOn(player: AirPlaySource): boolean {
  try {
    return player.isExternalPlaybackActive === true;
  } catch {
    return false;
  }
}

/** Whether `player` is playing on an AirPlay screen rather than in the app. */
export function useExternalPlayback(player: AirPlaySource): boolean {
  const subscribe = useCallback(
    (changed: () => void) => {
      const subscription = player.addListener('isExternalPlaybackActiveChange', changed);
      return () => subscription.remove();
    },
    [player],
  );
  return useSyncExternalStore(subscribe, () => externalOn(player));
}

/** Where `player`'s picture is: on an AirPlay screen (`external`), and
 *  anywhere but this screen, picture in picture included (`elsewhere`). */
export function useElsewhere(
  player: AirPlaySource,
  view: { inPip: boolean },
): { external: boolean; elsewhere: boolean } {
  const external = useExternalPlayback(player);
  return { external, elsewhere: view.inPip || external };
}
