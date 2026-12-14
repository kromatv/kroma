import { breakpoint } from '@kromatv/ui/tokens';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Dimensions, Platform, type ScaledSize, useWindowDimensions } from 'react-native';
import { isTablet } from '#mobile/lib/layout';

type StackOrientation = 'default' | 'portrait' | 'landscape';

type WindowSize = Pick<ScaledSize, 'width' | 'height'>;

export const PLAYER_ORIENTATION: StackOrientation = isTablet ? 'default' : 'portrait';

/** The orientation every screen but a player asks for in a window this size:
 *  free on a tablet, and on a phone once the window's shorter side reaches the
 *  regular width, as on a foldable's inner screen; upright otherwise. */
export function uprightOrientation(window: WindowSize): StackOrientation {
  const roomy = Math.min(window.width, window.height) >= breakpoint.md;
  return isTablet || roomy ? 'default' : 'portrait';
}

/** `uprightOrientation` of the live window, so it changes as a foldable opens
 *  and closes. */
export function useUprightOrientation(): StackOrientation {
  return uprightOrientation(useWindowDimensions());
}

export function playerOrientation(fullscreen: boolean): StackOrientation {
  if (isTablet) {
    return 'default';
  }
  return fullscreen ? 'landscape' : 'portrait';
}

function applyUpright(orientation: StackOrientation): void {
  if (Platform.OS !== 'ios') {
    return;
  }
  if (orientation === 'default') {
    void allowPlayerRotation();
    return;
  }
  void lockPlayerOrientation(false);
}

/** `useUprightOrientation`, applied to the iPhone scene as well while no player
 *  is shown, since a player holds a lock of its own. Android screens apply their
 *  stack's orientation. */
export function useUprightScene({
  playerShown,
}: Readonly<{ playerShown: boolean }>): StackOrientation {
  const upright = useUprightOrientation();
  useEffect(() => {
    if (!playerShown) {
      applyUpright(upright);
    }
  }, [playerShown, upright]);
  return upright;
}

/** Reapply the iPhone scene's portrait lock after a player modal dismisses, or
 *  release it while the window is large enough to turn freely. */
export function lockUpright(): void {
  applyUpright(uprightOrientation(Dimensions.get('window')));
}

/** Request phone scene rotation independently of its physical posture. */
export async function lockPlayerOrientation(fullscreen: boolean): Promise<void> {
  if (isTablet) {
    return;
  }
  const lock = fullscreen
    ? ScreenOrientation.OrientationLock.LANDSCAPE
    : ScreenOrientation.OrientationLock.PORTRAIT_UP;
  await ScreenOrientation.lockAsync(lock).catch(() => undefined);
}

export async function allowPlayerRotation(): Promise<void> {
  await ScreenOrientation.unlockAsync().catch(() => undefined);
}
