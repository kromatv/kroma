import type { ReactElement } from 'react';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { FocusReporter } from '#ui/lib/focus/focus-report';
import { usePerfSampler } from '#ui/lib/perf/perf-provider.component';
import type { GridGeometry } from './grid-geometry';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridCellOptions<T> extends Pick<VirtualGridProps<T>, 'renderItem'> {
  geometry: GridGeometry;
  headerRows: number;
  onRing: (row: number) => void;
}

export function useGridCell<T>({
  renderItem,
  geometry: { count, cell },
  headerRows,
  onRing,
}: GridCellOptions<T>): (item: T, index: number) => ReactElement {
  const perf = usePerfSampler();

  const onCellFocus = useStableCallback((index: number) => {
    const row = Math.floor(index / count);
    perf?.markGridFocus(row, index % count);
    onRing(row + headerRows);
  });

  return (item: T, index: number) => (
    <FocusReporter onFocus={onCellFocus} index={index}>
      {renderItem(item, index, cell)}
    </FocusReporter>
  );
}
