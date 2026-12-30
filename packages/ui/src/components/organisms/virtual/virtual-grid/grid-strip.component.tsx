import { NavigatorView } from '@kromatv/spatial-nav/react';
import type { ViewStyle } from 'react-native';
import { MovingStrip } from '#ui/components/organisms/virtual/moving-strip.component';
import { styles } from '#ui/core';
import type { Strip } from '#ui/lib/scroll/strip-scroller-types';
import type { GridGeometry } from './grid-geometry';
import { GridHeader } from './grid-header.component';
import { GridRow } from './grid-row.component';
import { type RowMetrics, type RowWindow, rowTop, tileRows } from './grid-rows';
import { useGridCell } from './use-grid-cell.hook';
import type { GridFocus } from './use-grid-focus.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridStripProps<T> extends Pick<VirtualGridProps<T>, 'data' | 'header' | 'renderItem'> {
  geometry: GridGeometry;
  metrics: RowMetrics;
  focus: GridFocus;
  /** The rows to mount. */
  shown: RowWindow;
  strip: Strip;
  gap: number;
  px: number;
  pt: number;
}

interface StripBox extends Pick<GridStripProps<unknown>, 'gap' | 'px' | 'pt'> {
  height: number;
  still: boolean;
}

const boxes = styles({
  row: { position: 'absolute', start: 0 },
  noPointer: { pointerEvents: 'none' },
});

function useStripStyles({ px, pt, gap, height, still }: StripBox) {
  const size: ViewStyle = { paddingHorizontal: px, paddingTop: pt, height };
  const content = [size, still ? boxes.noPointer : null];
  const row: ViewStyle = { ...boxes.row, flexDirection: 'row', gap };
  return { content, row };
}

/** What a `<VirtualGrid>` moves: its header, and the rows mounted around the focus. */
export function GridStrip<T>(props: Readonly<GridStripProps<T>>) {
  const { data, header, geometry, metrics, shown, strip } = props;
  const { onRing, onNode } = props.focus;
  const { headerRows, height } = metrics;
  const renderCell = useGridCell({ renderItem: props.renderItem, geometry, headerRows, onRing });

  const box = useStripStyles({ ...props, height, still: strip.still });
  const rows = { data, columns: geometry.count, style: box.row, renderCell, onNode };

  return (
    <MovingStrip axis="y" {...strip} style={box.content}>
      <NavigatorView direction="vertical" alignInGrid>
        {headerRows > 0 && shown.start === 0 ? (
          <GridHeader onRing={onRing} onNode={onNode}>
            {header}
          </GridHeader>
        ) : null}
        {tileRows(shown, metrics).map((row) => {
          const first = (row - headerRows) * geometry.count;
          return <GridRow {...rows} key={row} {...{ first, row }} top={rowTop(row, metrics)} />;
        })}
      </NavigatorView>
    </MovingStrip>
  );
}
