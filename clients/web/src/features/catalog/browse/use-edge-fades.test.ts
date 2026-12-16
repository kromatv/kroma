// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { fadeMask, useEdgeFades } from './use-edge-fades.hook';

function strip(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  const el = document.createElement('div');
  Object.defineProperties(el, {
    scrollLeft: { value: scrollLeft },
    scrollWidth: { value: scrollWidth },
    clientWidth: { value: clientWidth },
  });
  return { current: el };
}

describe('useEdgeFades', () => {
  it.each([
    ['at its start', 0, { start: false, end: true }],
    ['in its middle', 200, { start: true, end: true }],
    ['at its end', 600, { start: true, end: false }],
  ])('fades the edges that hide chips with the strip scrolled %s', (_, scrollLeft, fades) => {
    const { result } = renderHook(() => useEdgeFades(strip(scrollLeft, 900, 300)));

    act(() => result.current.update());

    expect(result.current.fades).toEqual(fades);
  });

  it('measures the strip again when the window is resized', () => {
    const { result } = renderHook(() => useEdgeFades(strip(600, 900, 300)));

    act(() => {
      window.dispatchEvent(new Event('resize'));
    });

    expect(result.current.fades).toEqual({ start: true, end: false });
  });

  it('keeps the same fades when a strip that fits is measured', () => {
    const { result } = renderHook(() => useEdgeFades(strip(0, 300, 300)));
    const before = result.current.fades;

    act(() => result.current.update());

    expect(result.current.fades).toBe(before);
  });

  it('fades nothing before the strip is mounted', () => {
    const { result } = renderHook(() => useEdgeFades({ current: null }));

    act(() => result.current.update());

    expect(result.current.fades).toEqual({ start: false, end: false });
  });
});

describe('fadeMask', () => {
  it.each([
    [{ start: false, end: false }, undefined],
    [{ start: true, end: false }, 'linear-gradient(90deg, transparent, #000 32px, #000)'],
    [
      { start: false, end: true },
      'linear-gradient(90deg, #000, #000 calc(100% - 32px), transparent)',
    ],
    [
      { start: true, end: true },
      'linear-gradient(90deg, transparent, #000 32px, #000 calc(100% - 32px), transparent)',
    ],
  ])('masks %o as %s', (fades, mask) => {
    expect(fadeMask(fades)).toBe(mask);
  });
});
