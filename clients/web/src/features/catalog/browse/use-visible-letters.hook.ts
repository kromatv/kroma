import type { LetterMark } from '@kromatv/core';
import type { LetterRange } from '@kromatv/ui/kit';
import { type RefObject, useEffect, useState } from 'react';
import { underBar } from '#web/features/catalog/browse/docked-bar';
import { lettersInSight } from '#web/features/catalog/browse/letters-in-sight';
import { measureOnScroll } from '#web/features/catalog/measure-on-scroll';
import { gridGeometry } from '#web/features/catalog/virtual-tile-grid.component';

const LEAST_SHOWN = 4;

const isSame = (a: LetterRange | undefined, b: LetterRange | undefined) =>
  a?.first === b?.first && a?.last === b?.last;

/** The letters of `marks` whose rows are on screen under the docked `bar`, for
 * the rail to cover. None for a view in another order, which has no marks. */
export function useVisibleLetters(
  marks: readonly LetterMark[],
  grid: RefObject<HTMLElement | null>,
  bar: RefObject<HTMLElement | null>,
): LetterRange | undefined {
  const [range, setRange] = useState<LetterRange>();
  useEffect(() => {
    if (marks.length === 0) {
      return undefined;
    }
    return measureOnScroll(() => {
      const geometry = gridGeometry(grid.current);
      if (!geometry) {
        return;
      }
      const sight = { top: underBar(bar.current) + LEAST_SHOWN, bottom: window.innerHeight };
      const next = lettersInSight(marks, geometry, sight);
      setRange((held) => (isSame(held, next) ? held : next));
    });
  }, [marks, grid, bar]);
  return marks.length > 0 ? range : undefined;
}
