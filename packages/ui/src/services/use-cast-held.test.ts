// @vitest-environment jsdom
import { DeviceId, type KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { type CastHeld, kromaDriven, lettingGo, useCastHeld } from './use-cast-held.hook';

const CLIENT = fakeClient();
const SALON = DeviceId.parse('tv-salon-01');
const CHROMECAST = DeviceId.parse('googlecast.living-room');

describe('useCastHeld', () => {
  it('forgets the selection and the list when the session ends, and keeps the last failure', () => {
    const { result, rerender } = renderHook<CastHeld, KromaClient | null>(useCastHeld, {
      initialProps: CLIENT,
    });
    act(() => {
      result.current.set.activeId(SALON);
      result.current.set.error('cast.failed');
    });

    rerender(null);

    expect(result.current).toMatchObject({ receivers: [], activeId: null, error: 'cast.failed' });
  });

  it('shows a callback made earlier what the last render showed', () => {
    const { result } = renderHook(() => useCastHeld(CLIENT));
    const { set, latest } = result.current;

    act(() => set.activeId(SALON));

    expect(latest.current).toEqual({ receivers: [], activeId: SALON });
    expect(result.current.set).toBe(set);
  });
});

describe('lettingGo', () => {
  it('ends the selection of that television only', () => {
    const letGo = lettingGo(SALON);

    expect(letGo(SALON)).toBeNull();
    expect(letGo(CHROMECAST)).toBe(CHROMECAST);
    expect(letGo(null)).toBeNull();
  });
});

describe('kromaDriven', () => {
  it('is the driven television, unless it is a Google Cast device or none', () => {
    expect(kromaDriven({ activeId: SALON })).toBe(SALON);
    expect(kromaDriven({ activeId: CHROMECAST })).toBeNull();
    expect(kromaDriven({ activeId: null })).toBeNull();
  });
});
