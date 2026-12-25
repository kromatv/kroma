import { useCallback, useContext } from 'react';
import {
  type Anchor,
  PageScrollContext,
  RailScrollContext,
  RowContext,
} from '#ui/lib/scroll/reveal-contexts';

/**
 * What a control uses to ask to be shown when it takes the focus: the page
 * reveals its row (or the control when it is in none), the rail the control.
 */
export function useRevealOnFocusBy(self: Anchor, pointerDriving: () => boolean): () => void {
  const page = useContext(PageScrollContext);
  const rail = useContext(RailScrollContext);
  const row = useContext(RowContext);
  return useCallback(() => {
    // A focus the pointer produced reveals nothing: scrolling under a cursor
    // that has not moved cascades into the page walking off on its own.
    if (pointerDriving()) {
      return;
    }
    rail?.(self);
    page?.(row ?? self);
  }, [page, rail, row, self, pointerDriving]);
}
