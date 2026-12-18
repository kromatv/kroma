// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type AirPlaySource, useExternalPlayback } from './use-external-playback.hook';

function airPlayPlayer() {
  const listeners = new Set<() => void>();
  const player = {
    isExternalPlaybackActive: false,
    addListener(_event: 'isExternalPlaybackActiveChange', listener: () => void) {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
  };
  const announce = () =>
    act(() => {
      listeners.forEach((listener) => listener());
    });
  return { player, listeners, announce };
}

const silent = () => ({ remove: () => undefined });

describe('external playback', () => {
  it('follows the player onto an AirPlay screen and back', () => {
    const { player, announce } = airPlayPlayer();

    const { result } = renderHook(() => useExternalPlayback(player));

    expect(result.current).toBe(false);
    player.isExternalPlaybackActive = true;
    announce();
    expect(result.current).toBe(true);
    player.isExternalPlaybackActive = false;
    announce();
    expect(result.current).toBe(false);
  });

  it('reads a player that is already on AirPlay when the screen opens', () => {
    const { player } = airPlayPlayer();
    player.isExternalPlaybackActive = true;

    const { result } = renderHook(() => useExternalPlayback(player));

    expect(result.current).toBe(true);
  });

  it('reads a released player or one with no AirPlay as playing here', () => {
    const released: AirPlaySource = {
      get isExternalPlaybackActive(): boolean {
        throw new Error('released');
      },
      addListener: silent,
    };
    const android: AirPlaySource = { addListener: silent };

    expect(renderHook(() => useExternalPlayback(released)).result.current).toBe(false);
    expect(renderHook(() => useExternalPlayback(android)).result.current).toBe(false);
  });

  it('stops listening when the screen closes', () => {
    const { player, listeners } = airPlayPlayer();

    const { unmount } = renderHook(() => useExternalPlayback(player));
    unmount();

    expect(listeners.size).toBe(0);
  });
});
