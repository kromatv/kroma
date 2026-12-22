// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFeaturedTitle } from '#web/features/catalog/browse/use-featured-title.hook';
import { metadataOf } from '#web/features/catalog/catalog-stage.fixture';

const SLIDE_MS = 8000;

const film = (title: string, rating: number) => ({
  title,
  backdrop: '/art.jpg',
  metadata: metadataOf({ rating }),
});

const FILMS = [film('good', 7), film('best', 9), film('fair', 5)];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function nextSlide() {
  act(() => {
    vi.advanceTimersByTime(SLIDE_MS);
  });
}

describe('useFeaturedTitle', () => {
  it('goes from the best title to the next one, and round again', () => {
    const { result } = renderHook(() => useFeaturedTitle(FILMS));

    const shown = [result.current?.title];
    for (let slide = 0; slide < 3; slide += 1) {
      nextSlide();
      shown.push(result.current?.title);
    }

    expect(shown).toEqual(['best', 'good', 'fair', 'best']);
  });

  it('starts again from the best of the titles it is given next', () => {
    const { result, rerender } = renderHook(({ films }) => useFeaturedTitle(films), {
      initialProps: { films: FILMS },
    });
    nextSlide();

    rerender({ films: [film('second', 3), film('first', 4)] });

    expect(result.current?.title).toBe('first');
  });

  it('has no title to show when none has artwork', () => {
    const bare = [{ ...film('bare', 9), backdrop: null }];

    const { result } = renderHook(() => useFeaturedTitle(bare));

    expect(result.current).toBeUndefined();
  });
});
