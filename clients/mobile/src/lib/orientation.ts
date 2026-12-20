import { breakpoint } from '@kromatv/ui/tokens';
import * as Device from 'expo-device';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { Dimensions, Platform, type ScaledSize, useWindowDimensions } from 'react-native';

type StackOrientation = 'all' | 'default' | 'portrait' | 'landscape';

type WindowSize = Pick<ScaledSize, 'width' | 'height'>;

const FREE_WINDOWS: ReadonlySet<Device.DeviceType | null> = new Set([
  Device.DeviceType.TABLET,
  Device.DeviceType.DESKTOP,
]);

/** Whether a window this size turns freely: a tablet's and a Mac's always do,
 *  and a phone's once its shorter side reaches the regular width, as on a
 *  foldable's inner screen. */
export function turnsFreely(window: WindowSize): boolean {
  return isLargeScreenDevice() || Math.min(window.width, window.height) >= breakpoint.md;
}

/** Whether this device is a tablet or a Mac, rather than a phone, whatever
 *  shape its window has: a foldable phone's inner screen is still a phone's. */
export function isLargeScreenDevice(): boolean {
  return FREE_WINDOWS.has(Device.deviceType);
}

/** `turnsFreely` of the live window, so it changes as a foldable opens and
 *  closes. */
export function useTurnsFreely(): boolean {
  return turnsFreely(useWindowDimensions());
}

/** The orientation a screen asks for in a window this size: every side,
 *  upside down included, where the window turns freely, upright otherwise. */
export function uprightOrientation(window: WindowSize): StackOrientation {
  return turnsFreely(window) ? 'all' : 'portrait';
}

/** `uprightOrientation` of the live window, so it changes as a foldable opens
 *  and closes. */
export function useUprightOrientation(): StackOrientation {
  return uprightOrientation(useWindowDimensions());
}

/** The orientation the player asks for: every side where the window turns
 *  freely; the system's own choice while the phone cannot tell how it is held
 *  (`automatic`); otherwise landscape in fullscreen and upright inline. */
export function playerOrientation({
  fullscreen,
  automatic,
}: Readonly<{ fullscreen: boolean; automatic: boolean }>): StackOrientation {
  if (turnsFreely(Dimensions.get('window'))) {
    return 'all';
  }
  if (automatic) {
    return 'default';
  }
  return fullscreen ? 'landscape' : 'portrait';
}

function applyUpright(orientation: StackOrientation): void {
  if (Platform.OS !== 'ios' || orientation === 'all') {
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

/** Reapply the iPhone scene's portrait lock after a player modal dismisses,
 *  unless the window is large enough to turn freely. */
export function lockUpright(): void {
  applyUpright(uprightOrientation(Dimensions.get('window')));
}

/** Request phone scene rotation independently of its physical posture. */
export async function lockPlayerOrientation(fullscreen: boolean): Promise<void> {
  if (turnsFreely(Dimensions.get('window'))) {
    return;
  }
  const lock = fullscreen
    ? ScreenOrientation.OrientationLock.LANDSCAPE
    : ScreenOrientation.OrientationLock.PORTRAIT_UP;
  await ScreenOrientation.lockAsync(lock).catch(() => undefined);
}

/** Lifts a phone's lock so the player turns with the device. A window that
 *  turns freely is left to its stack's orientation, which reaches every side:
 *  unlocking would steer it back to every side but upside down. */
export async function allowPlayerRotation(): Promise<void> {
  if (turnsFreely(Dimensions.get('window'))) {
    return;
  }
  await ScreenOrientation.unlockAsync().catch(() => undefined);
}
