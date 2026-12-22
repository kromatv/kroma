import { createContext, useContext, useMemo } from 'react';
import type { ViewStyle } from 'react-native';
import type { ResizableStorage } from '#ui/components/organisms/resizable/resizable-store';
import { useColumnDrag } from './column-drag.hook';
import { sharedBoxes, shownColumns } from './column-shares';
import { useColumnSizes } from './column-sizes.hook';
import { useColumnWidths } from './column-widths.hook';
import type { GridColumn } from './table-columns';

interface ColumnResize {
  seamAfter: (at: number) => boolean;
  share: (at: number) => number;
  measure: (at: number, width: number) => void;
  begin: () => void;
  drag: (at: number, delta: number, committed: boolean) => void;
  reset: () => void;
}

interface ResizeOptions {
  columns: readonly GridColumn[];
  step: number;
  resizable: boolean;
  autoSaveId: string | undefined;
  storage: ResizableStorage | null | undefined;
}

interface ColumnLayout {
  boxes: readonly ViewStyle[] | null;
  resize: ColumnResize | null;
}

const ResizeContext = createContext<ColumnResize | null>(null);

function useColumnResize(): ColumnResize | null {
  return useContext(ResizeContext);
}

function hasSeamAfter(shown: readonly number[], at: number): boolean {
  const seam = shown.indexOf(at);
  return seam >= 0 && seam < shown.length - 1;
}

function useColumnLayout({ columns, step, resizable, ...kept }: ResizeOptions): ColumnLayout {
  const shown = useMemo(() => shownColumns(columns, step), [columns, step]);
  const { sizes, keep, save, reset } = useColumnSizes({ shown, resizable, ...kept });
  const { shares: measured, measure, widthsNow } = useColumnWidths(shown, sizes);
  const { begin, drag } = useColumnDrag({ columns, shown, sizes, keep, save, widthsNow });
  const shares = sizes ?? measured;

  const resize = useMemo<ColumnResize | null>(() => {
    if (!resizable) {
      return null;
    }
    return {
      seamAfter: (at) => hasSeamAfter(shown, at),
      share: (at) => Math.round(shares[shown.indexOf(at)] ?? 0),
      measure,
      begin,
      drag,
      reset,
    };
  }, [resizable, shares, shown, measure, begin, drag, reset]);
  const boxes = useMemo(
    () => (sizes ? sharedBoxes(columns, shown, sizes) : null),
    [sizes, columns, shown],
  );

  return { boxes, resize };
}

export type { ColumnResize };
export { ResizeContext, useColumnLayout, useColumnResize };
