import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { type HandTravel, useHandTravel } from '#ui/lib/scroll/hand-travel.hook';
import { type RowMetrics, rowsInView } from './grid-rows';
import type { GridFocus } from './use-grid-focus.hook';

/** Leaves the strip where a wheel or a finger took it, with the focus on a row in view. */
export function useFreeTravel(focus: GridFocus, metrics: RowMetrics): Omit<HandTravel, 'onEnter'> {
  const { focusedRow, focusRow } = focus;
  const nearest = (offset: number) => {
    const { start, end } = rowsInView(offset, metrics);
    return Math.min(end, Math.max(start, focusedRow));
  };
  const shows = (offset: number) => nearest(offset) === focusedRow;
  const { offset, onTravel, release } = useHandTravel({ focused: focusedRow, shows });

  const turn = useStableCallback((to: number) => {
    onTravel(to);
    if (!shows(to)) {
      focusRow(nearest(to));
    }
  });

  return { offset, onTravel: turn, release };
}
