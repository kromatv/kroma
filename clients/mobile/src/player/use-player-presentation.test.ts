// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface Band {
  x: number;
  y: number;
  width: number;
  height: number;
}

function noFold(): Band | null {
  return null;
}

const state = vi.hoisted(() => ({
  setOptions: vi.fn(),
  restore: vi.fn(),
  rotate: vi.fn(),
  allow: vi.fn(),
  width: 402,
  height: 874,
  tablet: false,
  largeScreen: false,
  available: true as boolean | null,
  physical: 'portrait' as 'portrait' | 'landscape' | null,
  back: null as (() => boolean) | null,
  remove: vi.fn(),
  fold: noFold(),
}));
vi.mock('expo-router', () => ({ useNavigation: () => navigation }));
vi.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: state.width, height: state.height }),
  BackHandler: {
    addEventListener: (_event: string, listener: () => boolean) => {
      state.back = listener;
      return { remove: state.remove };
    },
  },
}));
vi.mock('#mobile/lib/orientation', () => ({
  useTurnsFreely: () => state.tablet,
  isLargeScreenDevice: () => state.largeScreen,
  lockUpright: state.restore,
  lockPlayerOrientation: state.rotate,
  allowPlayerRotation: state.allow,
  playerOrientation: ({ fullscreen, automatic }: { fullscreen: boolean; automatic: boolean }) => {
    if (state.tablet) {
      return 'all';
    }
    if (automatic) {
      return 'default';
    }
    return fullscreen ? 'landscape' : 'portrait';
  },
}));
vi.mock('../../modules/window-fold', () => ({ useWindowFold: () => state.fold }));
vi.mock('./use-physical-orientation.hook', () => ({
  usePhysicalOrientation: () => ({ available: state.available, orientation: state.physical }),
}));
const navigation = { setOptions: state.setOptions };
const frames = new Map<number, FrameRequestCallback>();

import { usePlayerPresentation } from './use-player-presentation.hook';

function nextFrame() {
  act(() => {
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach((callback) => callback(0));
  });
}

beforeEach(() => {
  Object.assign(state, {
    back: null,
    width: 402,
    height: 874,
    tablet: false,
    largeScreen: false,
    available: true,
    physical: 'portrait',
    fold: null,
  });
  frames.clear();
  let frameId = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});

describe('portrait-first playback', () => {
  it('follows the phone as it is turned on its side and stood up again', () => {
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    nextFrame();
    expect(result.current.fullscreen).toBe(false);
    expect(state.rotate).toHaveBeenLastCalledWith(false);
    state.physical = 'landscape';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
    expect(state.rotate).toHaveBeenLastCalledWith(true);
    expect(state.setOptions).toHaveBeenLastCalledWith({
      orientation: 'landscape',
      autoHideHomeIndicator: true,
    });
    state.physical = 'portrait';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(false);
    expect(state.rotate).toHaveBeenLastCalledWith(false);
  });

  it('holds explicit fullscreen while physically upright, then lets subsequent posture changes take over', () => {
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    nextFrame();
    act(() => result.current.toggle());
    nextFrame();
    expect(state.rotate).toHaveBeenLastCalledWith(true);
    state.width = 874;
    state.height = 402;
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
    expect(state.allow).not.toHaveBeenCalled();
    state.physical = 'landscape';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
    state.physical = 'portrait';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(false);
  });

  it('does not let the first sensor sample cancel an earlier fullscreen press', () => {
    state.physical = null;
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    act(() => result.current.toggle());
    state.physical = 'portrait';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
  });

  it('keeps minimize in portrait until physical posture changes again', () => {
    state.physical = 'landscape';
    state.width = 874;
    state.height = 402;
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    act(() => result.current.collapse());
    nextFrame();
    expect(result.current.fullscreen).toBe(false);
    expect(state.rotate).toHaveBeenLastCalledWith(false);
    state.physical = 'portrait';
    rerender();
    nextFrame();
    state.physical = 'landscape';
    rerender();
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
  });

  it('keeps what was asked between the turn of the phone and the frame that would take it back', () => {
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    state.physical = 'landscape';
    rerender();

    act(() => result.current.collapse());
    nextFrame();

    expect(result.current.fullscreen).toBe(false);
  });

  it('follows the phone again once it stands up, where no sensor says how it is held', () => {
    Object.assign(state, { available: false, physical: null, width: 874, height: 402 });
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    act(() => result.current.collapse());
    const collapsed = result.current.fullscreen;

    for (const [width, height] of [
      [402, 874],
      [874, 402],
    ]) {
      Object.assign(state, { width, height });
      rerender();
      nextFrame();
    }

    expect([collapsed, result.current.fullscreen]).toEqual([false, true]);
  });

  it('collapses fullscreen on hardware Back', () => {
    state.physical = 'landscape';
    const { result } = renderHook(() => usePlayerPresentation());
    act(() => {
      expect(state.back?.()).toBe(true);
    });
    expect(result.current.fullscreen).toBe(false);
    expect(state.remove).toHaveBeenCalledOnce();
  });

  it('cancels pending rotation and restores portrait when playback unmounts', () => {
    const { result, unmount } = renderHook(() => usePlayerPresentation());
    act(() => result.current.toggle());
    unmount();
    nextFrame();
    expect(state.restore).toHaveBeenCalledOnce();
    expect(state.rotate).not.toHaveBeenCalled();
    expect(frames.size).toBe(0);
  });

  it('uses interface rotation in a simulator while keeping button fullscreen locked', () => {
    state.available = false;
    state.physical = null;
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    nextFrame();
    expect(state.allow).toHaveBeenCalledOnce();
    expect(state.setOptions).toHaveBeenCalledWith({
      orientation: 'default',
      autoHideHomeIndicator: false,
    });
    state.width = 874;
    state.height = 402;
    rerender();
    expect(result.current.fullscreen).toBe(true);
    state.width = 402;
    state.height = 874;
    rerender();
    expect(result.current.fullscreen).toBe(false);
    act(() => result.current.toggle());
    nextFrame();
    expect(state.rotate).toHaveBeenLastCalledWith(true);
    expect(state.setOptions).toHaveBeenLastCalledWith({
      orientation: 'landscape',
      autoHideHomeIndicator: true,
    });
  });

  it('keeps tablet fullscreen in its current orientation', () => {
    state.tablet = true;
    const { result } = renderHook(() => usePlayerPresentation());
    act(() => result.current.toggle());
    nextFrame();
    expect(result.current.fullscreen).toBe(true);
    expect(state.rotate).not.toHaveBeenCalled();
    expect(state.setOptions).toHaveBeenLastCalledWith({
      orientation: 'all',
      autoHideHomeIndicator: true,
    });
  });
});

describe('on a foldable phone opened flat', () => {
  it('fills the inner screen while it is wider than it is tall, however the phone was last held', () => {
    Object.assign(state, { tablet: true, width: 951, height: 669, physical: 'portrait' });

    const { result } = renderHook(() => usePlayerPresentation());
    nextFrame();

    expect(result.current.fullscreen).toBe(true);
    expect(state.rotate).not.toHaveBeenCalled();
    expect(state.allow).toHaveBeenCalled();
  });

  it('stays inline on the inner screen turned upright', () => {
    Object.assign(state, { tablet: true, width: 669, height: 951, physical: 'landscape' });

    const { result } = renderHook(() => usePlayerPresentation());

    expect(result.current.fullscreen).toBe(false);
  });

  it('leaves a tablet lying on its side inline', () => {
    Object.assign(state, { tablet: true, largeScreen: true, width: 1180, height: 820 });

    const { result } = renderHook(() => usePlayerPresentation());

    expect(result.current.fullscreen).toBe(false);
  });
});

describe('on a partly folded screen', () => {
  it('leaves fullscreen while the screen is folded and goes back once it opens flat', () => {
    state.tablet = true;
    const band = { x: 0, y: 433, width: 626, height: 24 };
    const { result, rerender } = renderHook(() => usePlayerPresentation());
    act(() => result.current.toggle());

    state.fold = band;
    rerender();
    const folded = { ...result.current };
    state.fold = null;
    rerender();

    expect(folded.fullscreen).toBe(false);
    expect(folded.fold).toEqual(band);
    expect(result.current.fullscreen).toBe(true);
    expect(result.current.fold).toBeNull();
  });

  it('shows the home indicator while the screen is folded', () => {
    state.tablet = true;
    state.fold = { x: 0, y: 433, width: 626, height: 24 };

    renderHook(() => usePlayerPresentation());

    expect(state.setOptions).toHaveBeenLastCalledWith({
      orientation: 'all',
      autoHideHomeIndicator: false,
    });
  });
});
