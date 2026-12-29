// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSeasonFeed } from './season-feed.hook';

const SEASONS = [1, 2, 3, 4].map((number) => ({ number, lines: 10 }));

const feedOn = (opensOn: number | null) =>
  renderHook(
    (next: number | null) =>
      useSeasonFeed(SEASONS, { opensOn: next, linesOf: ({ lines }) => lines }),
    {
      initialProps: opensOn,
    },
  );

const numbers = ({ drawn }: { drawn: readonly { number: number }[] }) =>
  drawn.map(({ number }) => number);

describe('the seasons of a series in one list', () => {
  it('follow one another until the last', () => {
    const { result } = feedOn(3);
    const opening = numbers(result.current);

    act(() => result.current.goOn());

    expect(opening).toEqual([3]);
    expect(numbers(result.current)).toEqual([3, 4]);
    expect(result.current.isWhole).toBe(true);
  });

  it('begin again with the season picked', () => {
    const { result } = feedOn(1);
    act(() => result.current.goOn());

    act(() => result.current.pick(2));

    expect(numbers(result.current)).toEqual([2]);
    expect(result.current.isWhole).toBe(false);
  });

  it('take up the season being watched, once it is known', () => {
    const { result, rerender } = feedOn(null);

    rerender(2);

    expect(numbers(result.current)).toEqual([2]);
  });

  it('stay where the viewer took them when that season comes late', () => {
    const { result, rerender } = feedOn(null);
    act(() => result.current.goOn());

    rerender(4);

    expect(numbers(result.current)).toEqual([1, 2]);
  });
});
