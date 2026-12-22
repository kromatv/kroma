import { useCallback, useRef, useState } from 'react';
import { type MeasuredColumns, measuredColumns, sameShares, sharesOf } from './column-shares';

interface ColumnWidths {
  shares: readonly number[];
  measure: (at: number, width: number) => void;
  widthsNow: () => MeasuredColumns;
}

const NONE: readonly number[] = [];

function useColumnWidths(shown: readonly number[], sizes: readonly number[] | null): ColumnWidths {
  const resized = sizes !== null;
  const widths = useRef<number[]>([]);
  const [shares, setShares] = useState(NONE);

  const widthsNow = useCallback(() => measuredColumns(widths.current, shown), [shown]);
  const measure = useCallback(
    (at: number, width: number) => {
      widths.current[at] = width;
      const now = widthsNow();
      if (resized || now.room <= 0) {
        return;
      }
      const next = sharesOf(now).map(Math.round);
      setShares((was) => (sameShares(was, next) ? was : next));
    },
    [widthsNow, resized],
  );

  return { shares, measure, widthsNow };
}

export type { ColumnWidths };
export { useColumnWidths };
