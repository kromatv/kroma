import type { LetterMark } from '@kromatv/core';
import type { LetterRange } from '@kromatv/ui/kit';
import { type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { type ItemRange, lettersOnScreen, sameEnds } from '#mobile/lib/grid-scroll';
import type { CatalogueView } from './catalogue-view.hook';
import type { PosterGridHandle } from './poster-grid.component';

/** The alphabet beside a grid of `count` cards: the letters on screen, and the
 *  jump to the titles of one. From another order the titles are put in theirs
 *  first, and the jump lands once the grid has drawn it. */
export function useLetterRail(view: CatalogueView, count: number) {
  const grid = useRef<PosterGridHandle>(null);
  const jump = useLetterJump(view, grid);
  return { grid, jump, ...useLettersOnScreen(view.marks, count) };
}

function useLettersOnScreen(marks: readonly LetterMark[], count: number) {
  const [range, setRange] = useState<LetterRange>();
  const visible = useRef<ItemRange | null>(null);
  const read = useCallback(() => {
    const next = lettersOnScreen(marks, count, visible.current);
    setRange((was) => (sameEnds(was, next) ? was : next));
  }, [marks, count]);
  useEffect(read, [read]);
  const setVisible = (items: ItemRange | null) => {
    visible.current = items;
    read();
  };
  return { range, setVisible };
}

function useLetterJump(
  { sort, setSort, marks }: Pick<CatalogueView, 'sort' | 'setSort' | 'marks'>,
  grid: RefObject<PosterGridHandle | null>,
): (letter: string) => void {
  const pending = useRef<string | null>(null);
  const land = (letter: string | null) => {
    const mark = marks.find((candidate) => candidate.letter === letter);
    if (mark) {
      grid.current?.scrollToItem(mark.index);
    }
  };
  const landPending = useEffectEvent(() => {
    land(pending.current);
    pending.current = null;
  });
  useEffect(() => {
    if (sort === 'title') {
      landPending();
    }
  }, [sort]);
  return (letter) => {
    if (sort === 'title') {
      land(letter);
    } else {
      pending.current = letter;
      setSort('title');
    }
  };
}
