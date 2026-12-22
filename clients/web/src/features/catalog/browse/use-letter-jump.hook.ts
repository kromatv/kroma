import type { LetterMark, SortMode } from '@kromatv/core';
import { type RefObject, useLayoutEffect, useRef } from 'react';
import type { MoveSearch } from '#web/features/catalog/browse/browse-search';
import { underBar } from '#web/features/catalog/browse/docked-bar';
import { gridGeometry } from '#web/features/catalog/virtual-tile-grid.component';
import { rowBounds } from '#web/shared/lib/layout/tile-layout';

interface Letters {
  marks: readonly LetterMark[];
  grid: RefObject<HTMLElement | null>;
  bar: RefObject<HTMLElement | null>;
}

interface LetterJump extends Letters {
  sort: SortMode;
  onSearch: MoveSearch;
}

function scrollToLetter(letter: string, { marks, grid, bar }: Letters) {
  const mark = marks.find((one) => one.letter === letter);
  const geometry = gridGeometry(grid.current);
  if (mark && geometry) {
    const top = rowBounds(geometry, mark.index).top + window.scrollY - underBar(bar.current);
    window.scrollTo({ top: Math.max(top, 0) });
  }
}

/** Scrolls to the row a letter starts on. From another order it puts the page
 * in title order first, and lands once the grid is laid out again. */
export function useLetterJump({ sort, marks, grid, bar, onSearch }: LetterJump) {
  const awaited = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (awaited.current !== null && sort === 'title') {
      scrollToLetter(awaited.current, { marks, grid, bar });
      awaited.current = null;
    }
  }, [sort, marks, grid, bar]);

  return (letter: string) => {
    if (sort === 'title') {
      scrollToLetter(letter, { marks, grid, bar });
      return;
    }
    awaited.current = letter;
    onSearch({ sort: 'title' }, { resetScroll: false });
  };
}
