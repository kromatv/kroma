// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted((): { uses24hourClock: boolean | null } => ({ uses24hourClock: null }));
vi.mock('expo-localization', () => ({ useCalendars: () => [phone] }));

const { usePhoneTimeFormat } = await import('./phone-time-format.hook');

describe("the clock in the phone's own settings", () => {
  it.each([
    [true, '24h'],
    [false, '12h'],
    [null, null],
  ])('reads %s as %s', (uses24hourClock, clock) => {
    phone.uses24hourClock = uses24hourClock;

    const { result } = renderHook(() => usePhoneTimeFormat());

    expect(result.current).toBe(clock);
  });
});
