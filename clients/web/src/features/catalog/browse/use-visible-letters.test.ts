// @vitest-environment jsdom

import { act, fireEvent, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useVisibleLetters } from '#web/features/catalog/browse/use-visible-letters.hook';

const MARKS = [
  { letter: 'A', index: 0 },
  { letter: 'B', index: 4 },
];

let top = 0;

function pageOf(inner: string) {
  const grid = document.createElement('div');
  grid.innerHTML = inner;
  const laid = grid.firstElementChild;
  if (laid) {
    laid.getBoundingClientRect = () => DOMRect.fromRect({ y: top, height: 600 });
  }
  return { current: grid };
}

const LAID_OUT = '<ul data-tile-pitch="300" data-tile-columns="4"></ul>';

const NO_BAR = { current: null };

function scrollTo(next: number) {
  top = next;
  act(() => {
    fireEvent.scroll(window);
  });
}

beforeEach(() => {
  top = 0;
  vi.stubGlobal('innerHeight', 900);
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    run(0);
    return 0;
  });
});

describe('useVisibleLetters', () => {
  it('drops the letters that scroll off, down to none', () => {
    const grid = pageOf(LAID_OUT);
    const { result } = renderHook(() => useVisibleLetters(MARKS, grid, NO_BAR));

    const opened = result.current;
    scrollTo(-250);
    const further = result.current;
    scrollTo(-900);

    expect([opened, further, result.current]).toEqual([
      { first: 'A', last: 'B' },
      { first: 'B', last: 'B' },
      undefined,
    ]);
  });

  it('draws nothing again while the same letters stay on screen', () => {
    const grid = pageOf(LAID_OUT);
    const { result } = renderHook(() => useVisibleLetters(MARKS, grid, NO_BAR));

    const opened = result.current;
    scrollTo(-10);

    expect(result.current).toBe(opened);
  });

  it('lets a letter go once only a sliver of it shows under the bar', () => {
    const grid = pageOf(LAID_OUT);
    const { result } = renderHook(() => useVisibleLetters(MARKS, grid, NO_BAR));

    scrollTo(-202);

    expect(result.current).toEqual({ first: 'B', last: 'B' });
  });

  it('lights the one letter of a view that has no other', () => {
    const grid = pageOf(LAID_OUT);
    const single = MARKS.slice(0, 1);

    const { result } = renderHook(() => useVisibleLetters(single, grid, NO_BAR));

    expect(result.current).toEqual({ first: 'A', last: 'A' });
  });

  it('has no letter while the grid opens under the window', () => {
    top = 1000;
    const grid = pageOf(LAID_OUT);

    const { result } = renderHook(() => useVisibleLetters(MARKS, grid, NO_BAR));

    expect(result.current).toBeUndefined();
  });

  it('has no letter before the grid is laid out', () => {
    const grid = pageOf('');

    const { result } = renderHook(() => useVisibleLetters(MARKS, grid, NO_BAR));

    expect(result.current).toBeUndefined();
  });

  it('forgets its letters once the view leaves title order', () => {
    const grid = pageOf(LAID_OUT);
    const { result, rerender } = renderHook(({ marks }) => useVisibleLetters(marks, grid, NO_BAR), {
      initialProps: { marks: MARKS },
    });

    rerender({ marks: [] });

    expect(result.current).toBeUndefined();
  });
});
