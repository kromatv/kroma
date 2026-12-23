// Feeds the TV remote into the spatial navigator, which reacts only to a posted
// stream of directions.
//
// Read via `useTVEventHandler` rather than the plain emitter: this fork's
// emitter export has been unreliable.

import type { Direction } from '@kromatv/spatial-nav';
import { useCallback, useEffect, useEffectEvent, useRef } from 'react';
import {
  type HWEvent,
  type NativeSyntheticEvent,
  Platform,
  type TVKeyEvent,
  useTVEventHandler,
} from 'react-native';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { useInputGate } from '../input/input-gate';
import { useStableCallback } from '../parts/stable-callback.hook';
import { usePerfSampler } from '../perf/perf-provider.component';
import { useFocusServices } from './focus-services-context';
import { directionsOf, heldDirection } from './remote-events';
import { hostKeyDown, hostKeyUp } from './remote-host-keys';

const REPEAT_MS = 150;
const IS_ANDROID = Platform.OS === 'android';

// Resolved at module scope so the hook count never changes between builds.
const HAS_TV_EVENTS = typeof useTVEventHandler === 'function';
const useRemoteEvents: (handler: (event: HWEvent) => void) => void = HAS_TV_EVENTS
  ? useTVEventHandler
  : () => {};

function useRepeat() {
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stop = useStableCallback(() => clearInterval(timer.current));
  const start = useStableCallback((act: () => void) => {
    timer.current = setInterval(act, REPEAT_MS);
  });
  useEffect(() => stop, [stop]);
  return { start, stop };
}

/** Mounted by <FocusScope>. `on` lets a scope nested inside another opt out:
 * this posts to EVERY registered navigator, so two live bridges would deliver
 * each press twice. See <FocusScope>'s `bridge` prop. */
export function useRemoteBridge(on = true): void {
  const { remote } = useFocusServices();
  const { inputHeld } = useInputGate();
  const perf = usePerfSampler();
  const { start, stop } = useRepeat();
  const step = (direction: Direction) => remote.stepRing(direction, 'events', perf);
  const hold = (direction: Direction) => {
    step(direction);
    start(() => (inputHeld() ? stop() : step(direction)));
  };
  useRemoteEvents((event: HWEvent) => {
    stop();
    // A full-screen overlay (the brand intro) owns the remote while it's up.
    if (!on || inputHeld()) {
      return;
    }
    const held = heldDirection(event);
    if (!held) {
      directionsOf(event).forEach(step);
    } else if (event.eventKeyAction !== 1) {
      hold(held);
    }
  });
}

// Android TV: the new architecture (ReactSurfaceView) routes keys to per-view
// `onKeyDown` via JSKeyDispatcher instead of `onHWKeyEvent`, so `useTVEventHandler`
// above never fires. These are the props the key host in focus-root.component.tsx spreads
// onto the focused view; native's `enableKeyEvents` flag (turned on by
// clients/tv-native/plugins/with-tv-key-events.js) must also be set, or neither
// half does anything.

/** Empty off Android, where `useTVEventHandler` above is the whole story. */
export interface RemoteHostProps {
  onKeyDown?: (event: NativeSyntheticEvent<TVKeyEvent>) => void;
  onKeyUp?: (event: NativeSyntheticEvent<TVKeyEvent>) => void;
}

const NO_HOST_PROPS: RemoteHostProps = {};

/** Spread by <FocusRoot>. `on` takes <FocusScope>'s `bridge`: the key events
 * BUBBLE, so a scope nested inside another must not carry a second host or one
 * press walks the ring twice. */
export function useRemoteHostProps(on = true): RemoteHostProps {
  const { remote } = useFocusServices();
  const { inputHeld } = useInputGate();
  const perf = usePerfSampler();
  const onKeyDown = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<TVKeyEvent>) => {
      if (!inputHeld()) {
        hostKeyDown(remote, nativeEvent, perf);
      }
    },
    [perf, inputHeld, remote],
  );
  const onKeyUp = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<TVKeyEvent>) => hostKeyUp(remote, nativeEvent, perf),
    [perf, remote],
  );
  return IS_ANDROID && on ? { onKeyDown, onKeyUp } : NO_HOST_PROPS;
}

/**
 * Delivers hardware-keyboard keystrokes (e.g. a Bluetooth keyboard on Android TV)
 * to whoever is collecting text; directions are consumed above and never reach
 * here. Deliberately not wired to the `physicalKeyboard` capability, which swaps
 * in a native `TextInput` and would summon the platform IME over the on-screen
 * keyboard the remote still needs.
 */
export function useHardwareKeys(handle: (key: string) => void): void {
  // An effect event: one identity in the set for the subscriber's lifetime,
  // always calling the latest `handle`.
  const { remote } = useFocusServices();
  const forward = useEffectEvent((key: string) => handle(key));
  useEffect(() => {
    remote.typists.add(forward);
    return () => {
      remote.typists.delete(forward);
    };
  }, [remote]);
}

/**
 * Delivers d-pad presses to a chrome driving its own virtual focus (the
 * player): the Android mirror of the `useTVEventHandler` the player reads on
 * tvOS. Same effect-event identity trick as {@link useHardwareKeys}.
 */
export function useRemoteKeys(handle: (key: RemoteKey) => void): void {
  const { remote } = useFocusServices();
  const forward = useEffectEvent((key: RemoteKey) => handle(key));
  useEffect(() => {
    remote.remoteKeys.add(forward);
    return () => {
      remote.remoteKeys.delete(forward);
    };
  }, [remote]);
}
