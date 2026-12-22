import { NavigatorView } from '@kromatv/spatial-nav/react';
import { useMemo } from 'react';
import type { ViewStyle } from 'react-native';
import { MovingStrip } from '#ui/components/organisms/virtual/moving-strip.component';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { GridGeometry } from './grid-geometry';
import { GridHeader } from './grid-header.component';
import { GridRow } from './grid-row.component';
import { type RowMetrics, rowTop, tileRows } from './grid-rows';
import { useGridCell } from './use-grid-cell.hook';
import type { GridFocus } from './use-grid-focus.hook';
import type { GridTravel } from './use-grid-travel.hook';
import type { VirtualGridProps } from './virtual-grid-props';

interface GridStripProps<T> extends Pick<VirtualGridProps<T>, 'data' | 'header' | 'renderItem'> {
  geometry: GridGeometry;
  metrics: RowMetrics;
  focus: GridFocus;
  travel: GridTravel;
  gap: number;
  px: number;
  pt: number;
}

interface StripBox extends Pick<GridStripProps<unknown>, 'gap' | 'px' | 'pt'> {
  height: number;
}

// Every row is placed at its own offset down the strip, so only the mounted
// ones have to exist and they still land where the whole list would put them.
const boxesDefinition = styles({
  row: { position: 'absolute', start: 0 },
});

function useStripStyles({ px, pt, gap, height }: StripBox): Record<'content' | 'row', ViewStyle> {
  const boxes = useStyles(boxesDefinition);
  const content = useMemo<ViewStyle>(
    () => ({ paddingHorizontal: px, paddingTop: pt, height }),
    [px, pt, height],
  );
  const row = useMemo<ViewStyle>(
    () => ({ ...boxes.row, flexDirection: 'row', gap }),
    [gap, boxes.row],
  );
  return { content, row };
}

/** What a `<VirtualGrid>` moves: its header, and the rows mounted around the focus. */
export function GridStrip<T>(props: Readonly<GridStripProps<T>>) {
  const { data, header, geometry, metrics, travel, gap, px, pt } = props;
  const { onRing, onNode } = props.focus;
  const { headerRows, height } = metrics;
  const { shown, offset, wheeling } = travel;
  const renderCell = useGridCell({ renderItem: props.renderItem, geometry, headerRows, onRing });

  const strip = useStripStyles({ px, pt, gap, height });
  const rows = { data, columns: geometry.count, style: strip.row, renderCell, onNode };

  return (
    <MovingStrip axis="y" offset={offset} still={wheeling} style={strip.content}>
      <NavigatorView direction="vertical" alignInGrid>
        {headerRows > 0 && shown.start === 0 ? (
          <GridHeader onRing={onRing} onNode={onNode}>
            {header}
          </GridHeader>
        ) : null}
        {tileRows(shown, metrics).map((row) => (
          <GridRow
            {...rows}
            key={row}
            first={(row - headerRows) * geometry.count}
            row={row}
            top={rowTop(row, metrics)}
          />
        ))}
      </NavigatorView>
    </MovingStrip>
  );
}
