// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const PHONE = { width: 390, height: 844 };
const UNFOLDED = { width: 1020, height: 860 };

const TYPE = vi.hoisted(() => ({ PHONE: 1, TABLET: 2, DESKTOP: 3 }));
const device = vi.hoisted(() => ({
  os: 'ios' as 'ios' | 'android',
  type: 1,
  window: { width: 390, height: 844 },
}));
const lockAsync = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const unlockAsync = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return device.os;
    },
  },
  Dimensions: { get: () => device.window },
  useWindowDimensions: () => device.window,
}));
vi.mock('expo-screen-orientation', () => ({
  OrientationLock: { PORTRAIT_UP: 'portrait-up', LANDSCAPE: 'landscape' },
  lockAsync,
  unlockAsync,
}));
vi.mock('expo-device', () => ({
  DeviceType: TYPE,
  get deviceType() {
    return device.type;
  },
}));

async function load() {
  vi.resetModules();
  return import('./orientation');
}

describe('orientation', () => {
  beforeEach(() => {
    lockAsync.mockClear();
    unlockAsync.mockClear();
    device.os = 'ios';
    device.type = TYPE.PHONE;
    device.window = PHONE;
  });

  it('locks an iPhone upright through the module that owns the root controller', async () => {
    const { lockUpright, uprightOrientation } = await load();
    lockUpright();
    expect(lockAsync).toHaveBeenCalledWith('portrait-up');
    expect(uprightOrientation(PHONE)).toBe('portrait');
  });

  it('leaves an iPad free and locks nothing', async () => {
    device.type = TYPE.TABLET;
    const { lockUpright, uprightOrientation } = await load();
    lockUpright();
    expect(lockAsync).not.toHaveBeenCalled();
    expect(uprightOrientation(PHONE)).toBe('default');
  });

  it('leaves a Mac window free however small it is made, and locks nothing', async () => {
    device.type = TYPE.DESKTOP;
    device.window = { width: 520, height: 420 };
    const { lockUpright, playerOrientation, uprightOrientation } = await load();

    lockUpright();

    expect(lockAsync).not.toHaveBeenCalled();
    expect(uprightOrientation(device.window)).toBe('default');
    expect(playerOrientation(true)).toBe('default');
  });

  it('tells the stack on an Android phone, where the screens apply it themselves', async () => {
    device.os = 'android';
    const { lockUpright, uprightOrientation } = await load();
    lockUpright();
    expect(lockAsync).not.toHaveBeenCalled();
    expect(uprightOrientation(PHONE)).toBe('portrait');
  });

  it('lets an Android tablet rotate everywhere', async () => {
    device.os = 'android';
    device.type = TYPE.TABLET;
    const { uprightOrientation } = await load();
    expect(uprightOrientation(PHONE)).toBe('default');
  });

  it('lets a phone turn once its window is tablet-sized on the shorter side', async () => {
    const { uprightOrientation } = await load();
    expect(uprightOrientation(UNFOLDED)).toBe('default');
    expect(uprightOrientation({ width: 600, height: 600 })).toBe('default');
  });

  it('keeps a phone upright while its window is short of that, whichever way it is held', async () => {
    const { uprightOrientation } = await load();
    expect(uprightOrientation({ width: 844, height: 390 })).toBe('portrait');
    expect(uprightOrientation({ width: 1020, height: 599 })).toBe('portrait');
  });

  it('follows the window as a foldable opens and closes', async () => {
    const { useUprightOrientation } = await load();
    const { result, rerender } = renderHook(() => useUprightOrientation());
    const folded = result.current;

    device.window = UNFOLDED;
    rerender();

    expect(folded).toBe('portrait');
    expect(result.current).toBe('default');
  });

  it('releases the portrait lock on an iPhone whose window has grown to tablet size', async () => {
    device.window = UNFOLDED;
    const { lockUpright } = await load();

    lockUpright();
    await Promise.resolve();

    expect(lockAsync).not.toHaveBeenCalled();
    expect(unlockAsync).toHaveBeenCalledOnce();
  });

  it('locks an iPhone scene upright as it folds and lets it go as it opens', async () => {
    const { useUprightScene } = await load();
    const { rerender } = renderHook(() => useUprightScene({ playerShown: false }));
    device.window = UNFOLDED;

    rerender();
    await Promise.resolve();

    expect(lockAsync).toHaveBeenCalledExactlyOnceWith('portrait-up');
    expect(unlockAsync).toHaveBeenCalledOnce();
  });

  it('leaves the scene to a player that is shown', async () => {
    const { useUprightScene } = await load();

    const { result } = renderHook(() => useUprightScene({ playerShown: true }));

    expect(result.current).toBe('portrait');
    expect(lockAsync).not.toHaveBeenCalled();
  });

  it('requests landscape and portrait for the explicit presentation buttons', async () => {
    const { lockPlayerOrientation } = await load();
    await lockPlayerOrientation(true);
    expect(lockAsync).toHaveBeenLastCalledWith('landscape');
    await lockPlayerOrientation(false);
    expect(lockAsync).toHaveBeenLastCalledWith('portrait-up');
  });

  it('requests button rotation on Android without locking the surrounding app globally', async () => {
    device.os = 'android';
    const { lockPlayerOrientation } = await load();
    await lockPlayerOrientation(true);
    expect(lockAsync).toHaveBeenLastCalledWith('landscape');
  });

  it('keeps tablet fullscreen in its current orientation', async () => {
    device.type = TYPE.TABLET;
    const { lockPlayerOrientation } = await load();
    await lockPlayerOrientation(true);
    expect(lockAsync).not.toHaveBeenCalled();
  });

  it('gives phone screens the current mode mask and leaves tablets unrestricted', async () => {
    const phone = await load();
    expect(phone.playerOrientation(false)).toBe('portrait');
    expect(phone.playerOrientation(true)).toBe('landscape');
    device.type = TYPE.TABLET;
    const tablet = await load();
    expect(tablet.playerOrientation(false)).toBe('default');
    expect(tablet.playerOrientation(true)).toBe('default');
  });

  it('plays on an unfolded phone as on a tablet', async () => {
    device.window = UNFOLDED;
    const { playerOrientation, lockPlayerOrientation } = await load();

    await lockPlayerOrientation(true);

    expect(playerOrientation(true)).toBe('default');
    expect(lockAsync).not.toHaveBeenCalled();
  });

  it('counts a tablet and a Mac as large screens, and an unfolded phone as a phone', async () => {
    device.window = UNFOLDED;
    const unfolded = (await load()).isLargeScreenDevice();
    device.type = TYPE.TABLET;
    const tablet = (await load()).isLargeScreenDevice();
    device.type = TYPE.DESKTOP;
    const mac = (await load()).isLargeScreenDevice();

    expect({ unfolded, tablet, mac }).toEqual({ unfolded: false, tablet: true, mac: true });
  });

  it('follows whether the live window turns freely', async () => {
    const { useTurnsFreely } = await load();
    const { result, rerender } = renderHook(() => useTurnsFreely());
    const folded = result.current;

    device.window = UNFOLDED;
    rerender();

    expect(folded).toBe(false);
    expect(result.current).toBe(true);
  });

  it('releases the temporary lock so physical device turns can rotate the player', async () => {
    const { allowPlayerRotation } = await load();
    await allowPlayerRotation();
    expect(unlockAsync).toHaveBeenCalledOnce();
  });

  it('swallows a refused lock', async () => {
    lockAsync.mockImplementationOnce(() => Promise.reject(new Error('unsupported')));
    const { lockUpright } = await load();
    expect(() => lockUpright()).not.toThrow();
    await Promise.resolve();
  });

  it('swallows a refused automatic rotation policy', async () => {
    unlockAsync.mockRejectedValueOnce(new Error('unsupported'));
    const { allowPlayerRotation } = await load();
    await expect(allowPlayerRotation()).resolves.toBeUndefined();
  });
});
