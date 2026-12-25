/// <reference path="../types/react-native-tv.d.ts" />
// Read straight off the remote: `window` is undefined in React Native.

import { useEffect, useEffectEvent, useRef } from 'react';
import { BackHandler, type HWEvent, Platform } from 'react-native';
import {
  type PlayerKeysParams,
  routeRemoteKey,
} from '#ui/components/organisms/player/lib/player-keys';
import { useRemoteKeys } from '#ui/lib/focus/focus-remote.hook';
import { useRemoteEvents } from '#ui/lib/keys/remote-events.hook';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { backThroughBackHandler, isRemoteKeyUp } from '#ui/lib/keys/tv-remote';
import { useMenuKeys } from '#ui/lib/keys/use-menu-keys.hook';

// Clickpad and touch-surface swipes: they never fire for the same gesture.
const REMOTE_KEYS: Record<string, RemoteKey> = {
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  swipeUp: 'Up',
  swipeDown: 'Down',
  swipeLeft: 'Left',
  swipeRight: 'Right',
  select: 'Enter',
  // tvOS sends Menu once the key is claimed; Android TV's Back never reaches this stream.
  menu: 'Back',
  back: 'Back',
  playPause: 'PlayPause',
  play: 'Play',
  pause: 'Pause',
  fastForward: 'FastForward',
  rewind: 'Rewind',
  stop: 'Stop',
  nextTrack: 'Next',
  previousTrack: 'Prev',
};

// tvOS sends a press through the event stream, Android's new architecture through the focus root's
// host. A build where both fire would step twice, so the first to speak owns the player. Not a
// time window: a held d-pad has to keep seeking.
type Transport = 'events' | 'host';

function useOnePress(
  params: Readonly<PlayerKeysParams>,
): (key: RemoteKey, from: Transport) => void {
  const owner = useRef<Transport | null>(null);
  return useEffectEvent((key: RemoteKey, from: Transport) => {
    if (params.active === false) {
      return;
    }
    owner.current ??= from;
    if (owner.current !== from) {
      return;
    }
    routeRemoteKey(params, key);
  });
}

/**
 * Route the TV remote into the player; the native mirror of `usePlayerKeys.web.ts`
 * (same routing, different source: Metro picks this file, Vite the `.web` one).
 * No `preventDefault`: a claimed TV event has no default to suppress.
 */
export function usePlayerKeys(params: Readonly<PlayerKeysParams>): void {
  const menuKeys = useMenuKeys();
  // Unclaimed, tvOS leaves the app on Menu. Counted, as the screen underneath claims it too.
  const active = params.active !== false;
  useEffect(() => (active ? menuKeys.hold() : undefined), [menuKeys, active]);

  const route = useOnePress(params);

  const onRemote = useEffectEvent((evt: HWEvent) => {
    if (isRemoteKeyUp(evt)) {
      return;
    }
    const key = REMOTE_KEYS[evt.eventType];
    if (key) {
      route(key, 'events');
    }
  });
  useRemoteEvents(onRemote);
  // Android's new architecture never fires `useRemoteEvents`.
  useRemoteKeys((key) => route(key, 'host'));

  // Android quits the app on a Back nobody takes. Not on tvOS, where the fork builds BackHandler
  // on `menu` and one press would count twice, nor on a phone, whose Back belongs to the
  // navigator.
  const onBack = useEffectEvent(() => routeRemoteKey(params, 'Back'));
  useEffect(() => {
    if (!active || !backThroughBackHandler() || !Platform.isTV) {
      return undefined;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [active]);
}

export type { PlayerKeysParams };
