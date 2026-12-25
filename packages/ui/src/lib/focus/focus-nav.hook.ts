/// <reference path="../types/react-native-tv.d.ts" />
// The TV remote APIs exist only in the react-native-tvos fork, so this does nothing on mainline
// React Native.

import { useEffect } from 'react';
import { BackHandler, type HWEvent } from 'react-native';
import type { FocusNavHandlers } from './focus-types';
import { useNewScreen } from './new-screen.hook';
import { useInputGate } from '../input/input-gate';
import { useRemoteEvents } from '../keys/remote-events.hook';
import { backThroughBackHandler, isRemoteKeyUp } from '../keys/tv-remote';
import { useMenuKeys } from '../keys/use-menu-keys.hook';

// tvOS sends Menu as this event once the key is claimed; Android TV sends Back through
// BackHandler.
const BACK_EVENTS = new Set(['menu', 'back']);
const PLAY_PAUSE_EVENTS = new Set(['playPause', 'play', 'pause']);

function useBackKey(onBack: FocusNavHandlers['onBack'], inputHeld: () => boolean): void {
  const menuKeys = useMenuKeys();

  useEffect(() => {
    if (!onBack) {
      return undefined;
    }
    // Claimed, or tvOS backs out of the app.
    const releaseMenuKey = menuKeys.hold();
    // Not on tvOS, where the fork builds BackHandler on the same `menu` event: one press would
    // back out two screens. Not `Platform.isTV` either, which mainline React Native does not
    // define: the phone would lose its hardware Back. A held remote still answers `true`, or Back
    // would leave the app under an overlay.
    const sub = backThroughBackHandler()
      ? BackHandler.addEventListener('hardwareBackPress', () =>
          inputHeld() ? true : onBack() !== false,
        )
      : undefined;
    return () => {
      sub?.remove();
      releaseMenuKey();
    };
  }, [onBack, menuKeys, inputHeld]);
}

function useFocusNav({ onBack, onPlayPause, resetKey }: FocusNavHandlers): void {
  const { inputHeld } = useInputGate();
  useNewScreen(resetKey);
  useBackKey(onBack, inputHeld);

  useRemoteEvents((evt: HWEvent) => {
    if (isRemoteKeyUp(evt) || inputHeld()) {
      return;
    }
    if (BACK_EVENTS.has(evt.eventType)) {
      onBack?.();
    } else if (PLAY_PAUSE_EVENTS.has(evt.eventType)) {
      onPlayPause?.();
    }
  });
}

export { useFocusNav };
