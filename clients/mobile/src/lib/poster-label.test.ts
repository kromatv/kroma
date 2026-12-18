// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { Dimensions } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { posterLabelHeight, usePosterLabelHeight } from './poster-label';

function atFontScale(fontScale: number) {
  vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale });
}

describe('posterLabelHeight', () => {
  it('is two caption lines, a year and the room above them at the default size', () => {
    expect(posterLabelHeight(1)).toBe(6 + 2 * 18 + 16);
  });

  it('rounds each scaled block up so neither line is cut', () => {
    expect(posterLabelHeight(1.35)).toBe(6 + 49 + 22);
  });
});

describe('usePosterLabelHeight', () => {
  it.each([
    [1, 58],
    [1.2, 70],
    [2, 77],
    [3.571, 77],
    [0.823, 50],
  ])('at a system text size of %s is %s points tall', (fontScale, height) => {
    atFontScale(fontScale);

    const { result } = renderHook(() => usePosterLabelHeight());

    expect(result.current).toBe(height);
  });
});
