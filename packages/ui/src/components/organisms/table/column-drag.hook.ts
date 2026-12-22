import { useCallback, useRef } from 'react';
import {
  adjust,
  FULL,
  limitsFor,
  type PanelLimit,
  type PanelSpec,
  sameLayout,
  solve,
} from '#ui/components/organisms/resizable/resizable-layout';
import { floorSpecs, type MeasuredColumns, sharesOf } from './column-shares';
import type { ColumnSizes } from './column-sizes.hook';
import type { ColumnWidths } from './column-widths.hook';
import type { GridColumn } from './table-columns';

interface DragOptions
  extends Pick<ColumnSizes, 'sizes' | 'keep' | 'save'>, Pick<ColumnWidths, 'widthsNow'> {
  columns: readonly GridColumn[];
  shown: readonly number[];
}

interface DragStart {
  base: readonly number[];
  limits: readonly PanelLimit[];
  room: number;
}

interface ColumnDrag {
  begin: () => void;
  drag: (at: number, delta: number, committed: boolean) => void;
}

function dragStart(
  now: MeasuredColumns,
  specs: readonly PanelSpec[],
  sizes: readonly number[] | null,
): DragStart | null {
  if (now.room <= 0) {
    return null;
  }
  const limits = limitsFor(specs, now.room);
  return { base: solve(sizes ?? sharesOf(now), limits), limits, room: now.room };
}

function useColumnDrag(options: DragOptions): ColumnDrag {
  const { columns, shown, sizes, keep, save, widthsNow } = options;
  const start = useRef<DragStart | null>(null);

  const begin = useCallback(() => {
    start.current = dragStart(widthsNow(), floorSpecs(columns, shown), sizes);
  }, [columns, shown, sizes, widthsNow]);

  const drag = useCallback(
    (at: number, delta: number, committed: boolean) => {
      const from = start.current;
      const seam = shown.indexOf(at);
      if (!from || seam < 0) {
        return;
      }
      const next = adjust(from.base, seam, (delta / from.room) * FULL, from.limits);
      if (!sizes || !sameLayout(next, sizes)) {
        keep(next);
      }
      if (committed) {
        save(next);
      }
    },
    [shown, sizes, keep, save],
  );

  return { begin, drag };
}

export { useColumnDrag };
