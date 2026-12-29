import { type ReactNode, useMemo, useState } from 'react';
import { bandHeight, keepBandHeight } from '#web/features/catalog/band-height';
import type { GridBreak } from '#web/shared/lib/layout/tile-layout';

/** Something laid across a grid with `row` rows above it. */
export interface GridInsert {
  key: string;
  row: number;
  node: ReactNode;
}

export interface GridBreaks {
  breaks: readonly GridBreak[];
  onHeight: (key: string, height: number) => void;
}

/** The breaks a grid whose rows are `pitch` apart opens for its `inserts`, each
 * as tall as its insert last stood until `onHeight` says how tall it is. */
export function useGridBreaks(inserts: readonly GridInsert[], pitch: number): GridBreaks {
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map());
  const onHeight = (key: string, height: number) => {
    keepBandHeight(key, pitch, height);
    setHeights((current) => new Map(current).set(key, height));
  };
  const breaks = useMemo(
    () =>
      inserts.map(({ key, row }) => ({
        at: row,
        height: heights.get(key) ?? bandHeight(key, pitch),
      })),
    [inserts, heights, pitch],
  );
  return { breaks, onHeight };
}
