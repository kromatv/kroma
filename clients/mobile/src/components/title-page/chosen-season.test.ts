// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useChosenSeason } from './chosen-season.hook';

const chooser = (all: string[]) =>
  renderHook((seasons: string[]) => useChosenSeason(seasons), { initialProps: all });

describe('the season on screen', () => {
  it('is the first one until another is chosen', () => {
    const { result } = chooser(['one', 'two']);

    expect(result.current).toMatchObject({ all: ['one', 'two'], chosen: 0, season: 'one' });
  });

  it('is the one chosen', () => {
    const { result } = chooser(['one', 'two', 'three']);

    act(() => result.current.choose(1));

    expect(result.current).toMatchObject({ chosen: 1, season: 'two' });
  });

  it('falls back to the last one when the chosen one is gone', () => {
    const { result, rerender } = chooser(['one', 'two', 'three']);
    act(() => result.current.choose(2));

    rerender(['one', 'two']);

    expect(result.current.season).toBe('two');
  });

  it('is none for a series with no season', () => {
    const { result } = chooser([]);

    expect(result.current.season).toBeUndefined();
  });
});
