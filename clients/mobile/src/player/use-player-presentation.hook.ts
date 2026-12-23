import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import type { PhysicalOrientation } from './physical-orientation';
import { usePhysicalOrientation } from './use-physical-orientation.hook';

export function usePlayerPresentation() {
  const navigation = useNavigation();
  const { width, height } = useWindowDimensions();
  const tablet = useTurnsFreely();
  const physical = usePhysicalOrientation(!tablet);
  const landscape = width > height;
  const [requested, setRequested] = useState<boolean | null>(null);
  const fold = useWindowFold();
  const fullscreen = wantsFullscreen({
    folded: fold !== null,
    requested,
    largeScreen: isLargeScreenDevice(),
    landscape: liesOnItsSide({ turnsFreely: tablet, posture: physical.orientation, landscape }),
  });
  const manualRevision = useRef(0);
  const previousPhysical = useRef<PhysicalOrientation | null>(null);
  const choose = useCallback((value: boolean) => {
    manualRevision.current += 1;
    setRequested(value);
  }, []);
  const collapse = useCallback(() => choose(false), [choose]);
  const toggle = useCallback(() => choose(!fullscreen), [choose, fullscreen]);
  const automaticInterface = physical.available === false && requested === null;
  const orientation = playerOrientation({ fullscreen, automatic: automaticInterface });

  useLayoutEffect(() => {
    navigation.setOptions({ orientation, autoHideHomeIndicator: fullscreen });
  }, [navigation, orientation, fullscreen]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (automaticInterface || tablet) {
        void allowPlayerRotation();
      } else {
        void lockPlayerOrientation(fullscreen);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [automaticInterface, fullscreen, tablet]);

  useEffect(() => {
    const current = physical.orientation;
    if (current === null) {
      return undefined;
    }
    const previous = previousPhysical.current;
    previousPhysical.current = current;
    if (previous === null || current === previous) {
      return undefined;
    }
    const revision = manualRevision.current;
    const frame = requestAnimationFrame(() => {
      if (revision === manualRevision.current) {
        setRequested(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [physical.orientation]);

  useEffect(() => {
    if (physical.available !== false || requested !== false || landscape) {
      return undefined;
    }
    const frame = requestAnimationFrame(() => setRequested(null));
    return () => cancelAnimationFrame(frame);
  }, [physical.available, requested, landscape]);

  useEffect(() => () => lockUpright(), []);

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

  return { fullscreen, fold, collapse, toggle };
}

export type PlayerPresentation = ReturnType<typeof usePlayerPresentation>;
