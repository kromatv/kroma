/// <reference path="../types/react-native-tv.d.ts" />
// Native key source: the Apple TV / Android TV remote. Read directly (not via
// OS focus, see usePlayerNav) because `window` is UNDEFINED in React Native,
// unlike the web half which listens on it.

import { useEffect, useEffectEvent, useRef } from 'react';
import { BackHandler, type HWEvent, Platform, useTVEventHandler } from 'react-native';
import {
  type PlayerKeysParams,
  routeRemoteKey,
} from '#ui/components/organisms/player/lib/player-keys';
import { useRemoteKeys } from '#ui/lib/focus/focus-remote.hook';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { backThroughBackHandler, isRemoteKeyUp } from '#ui/lib/keys/tv-remote';
import { useMenuKeys } from '#ui/lib/keys/use-menu-keys.hook';

// Both the clickpad (up/down/left/right) and the touch-surface swipes
// (swipeUp/...) map here: different gesture recognizers that never both fire.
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
  // tvOS reports the Menu button as `menu` once the key is claimed (see
  // focus-nav). Android TV's Back is KEYCODE_BACK, which never reaches this
  // stream - it arrives through BackHandler instead (see below).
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

// Only exists in the react-native-tvos fork; on mainline RN (mobile) it's
// undefined, so this falls back to a no-op rather than changing hook count.
const useRemoteEvents: (handler: (event: HWEvent) => void) => void =
  typeof useTVEventHandler === 'function' ? useTVEventHandler : () => {};

// A press arrives here from two transports: tvOS reads it off the event stream,
// Android's new architecture off the focus root's key host. WHICH of them is
// live is a property of the build, not something this hook can read, so a build
// where both fire routes every press twice and the d-pad steps two controls for
// one press of the remote.
//
// The first transport to speak owns the player for as long as it is on screen.
// Same reasoning as the ring's (see lib/focus-remote): a time window would have
// to guess a remote's auto-repeat interval, and holding the d-pad has to keep
// seeking.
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
  // Claim Menu while mounted: unclaimed, tvOS treats it as "leave the app"
  // instead of closing the player. A shared counter, since the screen
  // underneath also claims it.
  const active = params.active !== false;
  useEffect(() => (active ? menuKeys.hold() : undefined), [menuKeys, active]);

  const route = useOnePress(params);

  const onRemote = useEffectEvent((evt: HWEvent) => {
    if (isRemoteKeyUp(evt)) {
      return;
    }
    const key = REMOTE_KEYS[evt.eventType];
    // focus/blur/pan and the long-press variants land here; ignoring them is the
    // whole point of an explicit map.
    if (key) {
      route(key, 'events');
    }
  });
  useRemoteEvents(onRemote);
  // Android's new architecture never fires `useRemoteEvents`; there the focus
  // root's key host feeds the d-pad in through here instead (see focus-remote).
  useRemoteKeys((key) => route(key, 'host'));

  // Android TV routes Back through BackHandler, not the TV event stream, so the
  // player has to claim it here or Android finishes the activity and quits the
  // app. Returning true keeps the press inside the player (mirrors focus-nav).
  //
  // Android TV and Tizen, nothing else. NOT `Platform.isTV` alone: on tvOS this
  // fork implements BackHandler *on top of* the same `menu` event REMOTE_KEYS
  // already maps to Back, so a claim there routes one press twice. NOT `OS`
  // alone either: on a phone the back button belongs to the navigator.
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
