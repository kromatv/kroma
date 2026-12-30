import { useEffect, useImperativeHandle } from 'react';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { SETTLE_MS } from '#ui/components/organisms/virtual/strip-motion';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useScrolledReport } from '#ui/lib/scroll/scrolled-report.hook';
import type { StripScrollerProps } from '#ui/lib/scroll/strip-scroller-types';
import { useTrailingRow } from '#ui/lib/scroll/trailing-row.hook';
import {
  catchUpWindow,
  freeWindow,
  type RowMetrics,
  type RowWindow,
  stripOffset,
  stripReach,
} from './grid-rows';
import { useFreeTravel } from './use-free-travel.hook';
import type { GridFocus } from './use-grid-focus.hook';
import type { VirtualGridProps } from './virtual-grid-props';

// So the next page is there by the time a held D-pad reaches it.
const END_THRESHOLD = 3;

interface GridTravelOptions extends Pick<
  VirtualGridProps<unknown>,
  'onScrolledChange' | 'onEndReached' | 'ref'
> {
  focus: GridFocus;
  metrics: RowMetrics;
}

export interface GridTravel {
  /** The rows to mount. */
  shown: RowWindow;
  scroll: Pick<StripScrollerProps, 'offset' | 'reach' | 'onTravel'>;
}

function usePlace(focus: GridFocus, metrics: RowMetrics) {
  const { focusedRow } = focus;
  const settledRow = useTrailingRow(focusedRow, SETTLE_MS);
  const free = useFreeTravel(focus, metrics);
  const reach = stripReach(metrics);
  if (free.offset === null) {
    const shown = catchUpWindow(focusedRow, settledRow, metrics, OVERSCAN);
    return { ...free, shown, offset: stripOffset(focusedRow, metrics), reach, last: focusedRow };
  }
  const offset = Math.min(free.offset, reach);
  const shown = freeWindow(offset, metrics, OVERSCAN);
  return { ...free, shown, offset, reach, last: shown.end - OVERSCAN };
}

export function useGridTravel(options: GridTravelOptions): GridTravel {
  const { focus, metrics, onScrolledChange, onEndReached, ref } = options;
  const { shown, offset, reach, last, onTravel, release } = usePlace(focus, metrics);

  const { placeRow } = focus;
  const toStart = useStableCallback(() => {
    placeRow(0);
    release();
  });
  useImperativeHandle(ref, () => ({ toStart }), [toStart]);

  const report = useScrolledReport(onScrolledChange);
  const scrolled = offset > 0;
  useEffect(() => report(scrolled), [scrolled, report]);

  const { count } = metrics;
  useEffect(() => {
    if (count > 1 && last >= count - 1 - END_THRESHOLD) {
      onEndReached?.();
    }
  }, [last, count, onEndReached]);

  return { shown, scroll: { offset, reach, onTravel } };
}
