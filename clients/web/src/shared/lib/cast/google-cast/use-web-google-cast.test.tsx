// @vitest-environment jsdom
import type { GoogleCastBridge } from '@kromatv/core';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWebGoogleCast } from './use-web-google-cast.hook';

const load = vi.hoisted(() => vi.fn<(win: object) => Promise<GoogleCastBridge | null>>());

vi.mock('./web-google-cast-load', () => ({ webGoogleCast: load }));

const bridge: GoogleCastBridge = {
  snapshot: () => ({ available: true, devices: [], connected: null, media: null }),
  subscribe: () => () => undefined,
  connect: async () => false,
  end: async () => undefined,
  load: async () => undefined,
  play: async () => undefined,
  pause: async () => undefined,
  seek: async () => undefined,
  setActiveTracks: async () => undefined,
};

function pending() {
  const settle = { resolve: (_found: GoogleCastBridge | null) => {} };
  const promise = new Promise<GoogleCastBridge | null>((resolve) => {
    settle.resolve = resolve;
  });
  return { promise, resolve: (found: GoogleCastBridge | null) => settle.resolve(found) };
}

afterEach(() => {
  load.mockReset();
});

describe('the Google Cast bridge of the page', () => {
  it('is there once the Web Sender is up', async () => {
    load.mockResolvedValue(bridge);

    const { result } = renderHook(() => useWebGoogleCast());

    await waitFor(() => expect(result.current).toBe(bridge));
    expect(load).toHaveBeenCalledWith(window);
  });

  it('stays away where this browser cannot cast', async () => {
    load.mockResolvedValue(null);

    const { result } = renderHook(() => useWebGoogleCast());

    await waitFor(() => expect(load).toHaveBeenCalled());
    expect(result.current).toBeUndefined();
  });

  it('is not taken by a page that left before the SDK came up', async () => {
    const sdk = pending();
    load.mockReturnValue(sdk.promise);
    const { result, unmount } = renderHook(() => useWebGoogleCast());

    unmount();
    sdk.resolve(bridge);
    await sdk.promise;

    expect(result.current).toBeUndefined();
  });
});
