// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { KitProvider } from '#ui/configure';
import type { DeviceStore } from '#ui/lib/device/device-store';
import { mapStore } from '#ui/map-store.fixture';
import { DEFAULT_SUB_APPEARANCE } from './subtitle-appearance';
import { useSubtitleAppearance } from './subtitle-appearance.hook';

const KEY = 'kroma.subtitleStyle';

describe('useSubtitleAppearance', () => {
  it('starts from the defaults, so a server render and the client agree', () => {
    const store = null;
    const { result } = renderHook(() => useSubtitleAppearance(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(KitProvider, { config: { deviceStore: store } }, children),
    });
    expect(result.current[0]).toEqual(DEFAULT_SUB_APPEARANCE);
  });

  it('hydrates a stored choice, migrating the names it was written under', () => {
    const store = mapStore({ [KEY]: JSON.stringify({ edge: 'outline', font: 'sans' }) });
    const { result } = renderHook(() => useSubtitleAppearance(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(KitProvider, { config: { deviceStore: store } }, children),
    });
    expect(result.current[0]).toMatchObject({ edge: 'uniform', font: 'propSans' });
  });

  it('keeps the defaults when the stored value is not JSON at all', () => {
    const store = mapStore({ [KEY]: '{oops' });
    const { result } = renderHook(() => useSubtitleAppearance(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(KitProvider, { config: { deviceStore: store } }, children),
    });
    expect(result.current[0]).toEqual(DEFAULT_SUB_APPEARANCE);
  });

  it('merges a partial change and writes the whole appearance back', () => {
    const store = mapStore();
    const { result } = renderHook(() => useSubtitleAppearance(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(KitProvider, { config: { deviceStore: store } }, children),
    });
    act(() => result.current[1]({ size: 'xl' }));
    expect(result.current[0]).toEqual({ ...DEFAULT_SUB_APPEARANCE, size: 'xl' });
    expect(JSON.parse(store.held.get(KEY) ?? '{}')).toEqual({
      ...DEFAULT_SUB_APPEARANCE,
      size: 'xl',
    });
  });

  it('honours the change even when the device store refuses to keep it', () => {
    const store: DeviceStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {},
    };
    const { result } = renderHook(() => useSubtitleAppearance(), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(KitProvider, { config: { deviceStore: store } }, children),
    });
    act(() => result.current[1]({ size: 'sm' }));
    expect(result.current[0].size).toBe('sm');
  });
});
