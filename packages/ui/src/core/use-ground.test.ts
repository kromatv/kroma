// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { Appearance } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStyleTestHost } from '#ui/testing-style';
import { useGround } from './use-ground.hook';

const { renderHook, applyMode } = createStyleTestHost();

afterEach(() => {
  applyMode('system');
});

describe('the ground on a browser', () => {
  it('is the mode the page states', () => {
    applyMode('light');

    const { result } = renderHook(() => useGround());

    expect(result.current).toBe('light');
  });

  it('follows a switch of the stated mode', () => {
    applyMode('light');
    const { result } = renderHook(() => useGround());

    act(() => applyMode('dark'));

    expect(result.current).toBe('dark');
  });

  it("is the system's while the page states none", () => {
    vi.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');

    const { result } = renderHook(() => useGround());

    expect(result.current).toBe('dark');
  });

  it('follows the system when it changes', () => {
    const changed: Array<() => void> = [];
    const scheme = vi.spyOn(Appearance, 'getColorScheme').mockReturnValue('dark');
    vi.spyOn(Appearance, 'addChangeListener').mockImplementation((listener) => {
      changed.push(() => listener({ colorScheme: 'light' }));
      return { remove: () => undefined };
    });
    const { result } = renderHook(() => useGround());

    scheme.mockReturnValue('light');
    act(() => changed.forEach((change) => change()));

    expect(result.current).toBe('light');
  });
});
