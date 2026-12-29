import { Animated } from 'react-native';
import { describe, expect, it } from 'vitest';
import { inSight, trackPages } from './page-track';

const read = (value: Animated.AnimatedInterpolation<number>) => Number(JSON.stringify(value));

describe('what follows a row of pages', () => {
  it('goes straight from one stop to the next', () => {
    const stops = [2, 1, 2, 3];

    const drawn = [1, 1.5, 2, 2.5].map((page) =>
      read(trackPages(new Animated.Value(page), stops, (stop) => stop * 100)),
    );

    expect(drawn).toEqual([100, 150, 200, 250]);
  });

  it('is there for as long as any of its page can be seen', () => {
    const shown = [1.01, 1.5, 2, 2.5, 2.99].map((page) =>
      read(inSight(new Animated.Value(page), 2)),
    );

    expect(shown).toEqual([1, 1, 1, 1, 1]);
  });

  it('is gone once the row stands on another page', () => {
    const shown = [-3, 1, 3, 7].map((page) => read(inSight(new Animated.Value(page), 2)));

    expect(shown).toEqual([0, 0, 0, 0]);
  });
});
