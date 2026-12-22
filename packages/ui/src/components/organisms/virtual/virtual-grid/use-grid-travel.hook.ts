import { type RefObject, useContext, useEffect } from 'react';
import type { View } from 'react-native';
import { OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { SETTLE_MS } from '#ui/components/organisms/virtual/strip-motion';
import { ScrolledReport } from '#ui/lib/scroll/scrolled-report';
import { useTrailingRow } from '#ui/lib/scroll/trailing-row.hook';
import {
  catchUpWindow,
  freeOffset,
  type RowMetrics,
  type RowWindow,
  stripOffset,
} from './grid-rows';
import type { GridFocus } from './use-grid-focus.hook';
import { useWheelScroll } from './use-wheel-rows.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridTravelOptions extends Pick<VirtualGridProps<unknown>, 'onScrolledChange'> {
  viewport: RefObject<View | null>;
  focus: GridFocus;
  metrics: RowMetrics;
  pitch: number;
}

export interface GridTravel {
  /** The rows to mount. */
  shown: RowWindow;
  offset: number;
  /** Whether a wheel is dragging the strip right now. */
  wheeling: boolean;
}

export function useGridTravel(options: GridTravelOptions): GridTravel {
  const { viewport, focus, metrics, pitch, onScrolledChange } = options;
  const { focusedRow, focusRow } = focus;
  const settledRow = useTrailingRow(focusedRow, SETTLE_MS);

  const rows = { focus: focusRow, focusedRow };
  const lastRow = Math.max(0, metrics.count - metrics.headerRows - 1);
  const fraction = useWheelScroll(viewport, rows, lastRow, metrics.headerRows, pitch);

  const offset =
    fraction === null ? stripOffset(focusedRow, metrics) : freeOffset(fraction, metrics);
  useScrolledReport(offset, onScrolledChange);

  const shown = catchUpWindow(focusedRow, settledRow, metrics, OVERSCAN);
  return { shown, offset, wheeling: fraction !== null };
}

function useScrolledReport(
  offset: number,
  onScrolledChange: GridTravelOptions['onScrolledChange'],
): void {
  const report = useContext(ScrolledReport);
  const notify = onScrolledChange ?? report;
  const scrolled = offset > 0;
  useEffect(() => {
    notify?.(scrolled);
  }, [scrolled, notify]);
}
