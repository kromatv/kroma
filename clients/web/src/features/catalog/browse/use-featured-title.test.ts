// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useFeaturedTitle } from '#web/features/catalog/browse/use-featured-title.hook';

const SLIDE_MS = 8000;

const FILMS = ['best', 'good', 'fair'];

beforeEach(() => {
  vi.useFakeTimers();
});

function nextSlide() {
  act(() => {
    vi.advanceTimersByTime(SLIDE_MS);
  });
}

describe('useFeaturedTitle', () => {
  it('goes from the first title to the next one, and round again', () => {
    const { result } = renderHook(() => useFeaturedTitle(FILMS));

    const shown = [result.current];
    for (let slide = 0; slide < 3; slide += 1) {
      nextSlide();
      shown.push(result.current);
    }

    expect(shown).toEqual(['best', 'good', 'fair', 'best']);
  });

  it('starts again from the first of the titles it is given next', () => {
    const { result, rerender } = renderHook(({ films }) => useFeaturedTitle(films), {
      initialProps: { films: FILMS },
    });
    nextSlide();

    rerender({ films: ['first', 'second'] });

    expect(result.current).toBe('first');
  });

  it('has no title to show when none has artwork', () => {
    const { result } = renderHook(() => useFeaturedTitle([]));

    expect(result.current).toBeUndefined();
  });
});
