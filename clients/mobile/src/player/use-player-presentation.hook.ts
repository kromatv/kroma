import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect } from 'react';
import { BackHandler, useWindowDimensions } from 'react-native';
import {
  allowPlayerRotation,
  isLargeScreenDevice,
  lockPlayerOrientation,
  lockUpright,
  playerOrientation,
  useTurnsFreely,
} from '#mobile/lib/orientation';
import { useWindowFold } from '../../modules/window-fold';
import { liesOnItsSide, wantsFullscreen } from './fullscreen-choice';
import { onNextFrame, useFullscreenRequest } from './use-fullscreen-request.hook';
import { usePhysicalOrientation } from './use-physical-orientation.hook';

interface Turning {
  fullscreen: boolean;
  automatic: boolean;
  tablet: boolean;
}

function useScreenTurn({ fullscreen, automatic, tablet }: Turning) {
  const navigation = useNavigation();
  const orientation = playerOrientation({ fullscreen, automatic });
  useLayoutEffect(() => {
    navigation.setOptions({ orientation, autoHideHomeIndicator: fullscreen });
  }, [navigation, orientation, fullscreen]);

  const free = automatic || tablet;
  useEffect(
    () =>
      onNextFrame(() => {
        void (free ? allowPlayerRotation() : lockPlayerOrientation(fullscreen));
      }),
    [free, fullscreen],
  );
  useEffect(() => () => lockUpright(), []);
}

function useBackOutOf({ fullscreen, collapse }: { fullscreen: boolean; collapse: () => void }) {
  useEffect(() => {
    if (!fullscreen) {
      return undefined;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      collapse();
      return true;
    });
    return () => subscription.remove();
  }, [fullscreen, collapse]);
}

/** Whether the player fills the screen, turning it to match: as the viewer asked
 * with `toggle`, `collapse` or Android's Back, else as the phone is held. `fold`
 * is the hinge the player splits around on a folded screen. */
export function usePlayerPresentation() {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const tablet = useTurnsFreely();
  const fold = useWindowFold();
  const { available, orientation: posture } = usePhysicalOrientation({ enabled: !tablet });
  const sensorless = available === false;
  const { requested, ask } = useFullscreenRequest({ posture, sensorless, landscape });
  const fullscreen = wantsFullscreen({
    folded: fold !== null,
    requested,
    largeScreen: isLargeScreenDevice(),
    landscape: liesOnItsSide({ turnsFreely: tablet, posture, landscape }),
  });
  const collapse = useCallback(() => ask(false), [ask]);
  const toggle = useCallback(() => ask(!fullscreen), [ask, fullscreen]);
  useScreenTurn({ fullscreen, automatic: sensorless && requested === null, tablet });
  useBackOutOf({ fullscreen, collapse });
  return { fullscreen, fold, collapse, toggle };
}

export type PlayerPresentation = ReturnType<typeof usePlayerPresentation>;
