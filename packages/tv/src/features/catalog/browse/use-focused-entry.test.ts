// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusedEntry } from '#tv/features/catalog/browse/use-focused-entry.hook';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { mediaCard } from '#tv/shared/media.fixtures';

const film = (id: string): CatalogEntry => ({ kind: 'movie', item: mediaCard({ id }) });

const ALIEN = film('m1');
const UP = film('m2');

const grid = (entries: CatalogEntry[], section = 'films') =>
  renderHook((props) => useFocusedEntry(props.entries, props.section), {
    initialProps: { entries, section },
  });

describe('the entry the focus is on', () => {
  it('is the first until a tile has the focus', () => {
    const { result } = grid([ALIEN, UP]);
    const [before, focus] = result.current;

    act(() => focus('m2'));

    expect(before).toBe(ALIEN);
    expect(result.current[0]).toBe(UP);
  });

  it('is the first again once a filter takes the focused one away', () => {
    const { result, rerender } = grid([ALIEN, UP]);
    act(() => result.current[1]('m2'));

    rerender({ entries: [ALIEN], section: 'films' });

    expect(result.current[0]).toBe(ALIEN);
  });

  it('starts over in the next section, even one that holds the same title', () => {
    const { result, rerender } = grid([ALIEN, UP]);
    act(() => result.current[1]('m2'));

    rerender({ entries: [ALIEN, UP], section: 'mylist' });

    expect(result.current[0]).toBe(ALIEN);
  });

  it('draws the grid again only when another tile takes the focus', () => {
    const drawn = vi.fn();
    const { result } = renderHook(() => {
      useEffect(() => drawn());
      return useFocusedEntry([ALIEN, UP], 'films');
    });
    act(() => result.current[1]('m2'));
    drawn.mockClear();

    act(() => result.current[1]('m2'));

    expect(drawn).not.toHaveBeenCalled();
  });

  it('is none in an empty grid', () => {
    expect(grid([]).result.current[0]).toBeNull();
  });
});
