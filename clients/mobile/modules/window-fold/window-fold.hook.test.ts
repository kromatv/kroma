// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (event: unknown) => void;

interface FakeNative {
  current: () => unknown;
  addListener: (name: string, listener: Listener) => { remove: () => void };
}

const env: { native: FakeNative | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

const BAND = { x: 0, y: 433, width: 626, height: 24 };

function fakeNative(current: unknown) {
  const listeners = new Set<Listener>();
  const remove = vi.fn();
  env.native = {
    current: () => current,
    addListener: (_name, listener) => {
      listeners.add(listener);
      return {
        remove: () => {
          listeners.delete(listener);
          remove();
        },
      };
    },
  };
  return { emit: (event: unknown) => listeners.forEach((listener) => listener(event)), remove };
}

async function load() {
  vi.resetModules();
  return import('./window-fold.hook.ts');
}

beforeEach(() => {
  env.native = null;
});

describe('the fold of the window', () => {
  it('is null on a build without the native half', async () => {
    const { useWindowFold } = await load();

    const { result } = renderHook(() => useWindowFold());

    expect(result.current).toBeNull();
  });

  it('starts from the fold the native half already knows', async () => {
    fakeNative(BAND);
    const { useWindowFold } = await load();

    const { result } = renderHook(() => useWindowFold());

    expect(result.current).toEqual(BAND);
  });

  it('follows the screen as it folds and opens flat', async () => {
    const native = fakeNative(null);
    const { useWindowFold } = await load();
    const { result } = renderHook(() => useWindowFold());

    act(() => native.emit({ fold: BAND }));
    const folded = result.current;
    act(() => native.emit({ fold: null }));

    expect(folded).toEqual(BAND);
    expect(result.current).toBeNull();
  });

  it('reads a change it cannot parse as no fold', async () => {
    const native = fakeNative(BAND);
    const { useWindowFold } = await load();
    const { result } = renderHook(() => useWindowFold());

    act(() => native.emit({ fold: { y: 'half' } }));

    expect(result.current).toBeNull();
  });

  it('stops listening when the screen using it goes away', async () => {
    const native = fakeNative(null);
    const { useWindowFold } = await load();
    const { unmount } = renderHook(() => useWindowFold());

    unmount();

    expect(native.remove).toHaveBeenCalledOnce();
  });
});
