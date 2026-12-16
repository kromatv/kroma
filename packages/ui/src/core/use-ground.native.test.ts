// @vitest-environment jsdom

import { act } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createStyleTestHost } from '#ui/testing-style';
import { KROMA, KROMA_LIGHT } from './theme';
import { useGround } from './use-ground.hook';
import { ThemeProvider } from './use-theme.hook';

const { renderHook, setTheme, applyMode } = createStyleTestHost();

afterEach(() => {
  applyMode('system');
  setTheme(KROMA);
});

function wearing(theme: typeof KROMA) {
  return function Wearer({ children }: Readonly<{ children: ReactNode }>) {
    return createElement(ThemeProvider, { theme }, children);
  };
}

describe('the ground on a device', () => {
  it('is light while the root wears the paper theme', () => {
    applyMode('light');

    const { result } = renderHook(() => useGround());

    expect(result.current).toBe('light');
  });

  it('is the theme a scope wears, whatever ground the person chose', () => {
    applyMode('light');

    const { result } = renderHook(() => useGround(), { wrapper: wearing(KROMA) });

    expect(result.current).toBe('dark');
  });

  it('follows a swap of the theme', () => {
    const { result } = renderHook(() => useGround());

    act(() => setTheme(KROMA_LIGHT));

    expect(result.current).toBe('light');
  });
});
