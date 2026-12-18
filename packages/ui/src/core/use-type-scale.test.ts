// @vitest-environment jsdom

import { Dimensions } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { growth } from '#ui/core/tokens';
import { createStyleTestHost } from '#ui/testing-style';
import { createTheme, KROMA } from './theme';
import { useTextScale, useTypeScale } from './use-type-scale.hook';

const styleHost = createStyleTestHost();
const { renderHook, setTheme } = styleHost;

afterEach(() => setTheme(KROMA));

function atFontScale(fontScale: number) {
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
}

describe('useTextScale', () => {
  it('follows the system text size up to the cap', () => {
    atFontScale(1.2);

    const { result } = renderHook(() => useTextScale(growth.standard));

    expect(result.current).toBe(1.2);
  });

  it('stops at the cap past it', () => {
    atFontScale(3.571);

    const { result } = renderHook(() => useTextScale(growth.standard));

    expect(result.current).toBe(growth.standard);
  });
});

describe('useTypeScale', () => {
  it('is 1 at the default text size, whatever the role', () => {
    atFontScale(1);

    const { result } = renderHook(() => [useTypeScale('body'), useTypeScale('hero')]);

    expect(result.current).toEqual([1, 1]);
  });

  it('holds each role to its own growth at AX5', () => {
    atFontScale(3.571);

    const { result } = renderHook(() => [
      useTypeScale(),
      useTypeScale('title'),
      useTypeScale('overline'),
    ]);

    expect(result.current).toEqual([growth.body, growth.largeTitle, growth.standard]);
  });

  it('holds a resized string to its role’s largest size', () => {
    atFontScale(3.571);

    const { result } = renderHook(() => useTypeScale('body', 31));

    expect(result.current).toBeCloseTo((16 * growth.body) / 31, 6);
  });

  it('reads the growth the active theme states', () => {
    setTheme(createTheme({ typeSpec: { body: { ...KROMA.typeSpec.body, grow: 1.2 } } }));
    atFontScale(2);

    const { result } = renderHook(() => useTypeScale('body'));

    expect(result.current).toBe(1.2);
  });
});
