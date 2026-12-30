// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { isTurnedOn } from './device-switch';
import { useDeviceSwitch } from './device-switch.hook';

const KEY = 'kroma.a-switch';

describe('useDeviceSwitch', () => {
  it('is off until it is turned on, and stays on from then on', () => {
    const first = renderHook(() => useDeviceSwitch(KEY));
    expect(first.result.current.isOn).toBe(false);

    act(() => first.result.current.change(true));
    const later = renderHook(() => useDeviceSwitch(KEY));

    expect(first.result.current.isOn).toBe(true);
    expect(later.result.current.isOn).toBe(true);
    expect(isTurnedOn(localStorage, KEY)).toBe(true);
  });

  it('leaves nothing behind once turned off', () => {
    const { result } = renderHook(() => useDeviceSwitch(KEY));
    act(() => result.current.change(true));

    act(() => result.current.change(false));

    expect(result.current.isOn).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('is off on a device with no store', () => {
    expect(isTurnedOn(null, KEY)).toBe(false);
  });
});
