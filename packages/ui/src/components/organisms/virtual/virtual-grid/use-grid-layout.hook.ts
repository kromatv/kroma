import { useMemo } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { type GridGeometry, gridGeometry } from './grid-geometry';
import { type RowMetrics, rowMetrics } from './grid-rows';
import { useGridBox } from './use-grid-box.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridLayoutOptions extends Pick<
  VirtualGridProps<unknown>,
  'data' | 'min' | 'columns' | 'itemHeight' | 'rowGap' | 'width' | 'header' | 'headerHeight'
> {
  ratio: number;
  gap: number;
  px: number;
}

interface GridLayout {
  geometry: GridGeometry;
  metrics: RowMetrics;
  onLayout: (event: LayoutChangeEvent) => void;
}

export function useGridLayout(options: GridLayoutOptions): GridLayout {
  const { data, min, columns, itemHeight, ratio, gap, px } = options;
  const { rowGap = gap, headerHeight = 0 } = options;
  const { width: measured, height: viewport, onLayout } = useGridBox();
  const width = measured > 0 ? measured : (options.width ?? 0);

  const geometry = useMemo(
    () => gridGeometry({ width, px, columns, min, itemHeight, ratio, gap, rowGap }),
    [width, px, columns, min, itemHeight, ratio, gap, rowGap],
  );

  const { count, pitch } = geometry;
  const rows = Math.ceil(data.length / count);
  const header = Boolean(options.header) && Boolean(headerHeight);
  const metrics = useMemo(
    () => rowMetrics({ rows, pitch, gap: rowGap, header, headerSize: headerHeight, viewport }),
    [rows, pitch, rowGap, header, headerHeight, viewport],
  );

  return { geometry, metrics, onLayout };
}
