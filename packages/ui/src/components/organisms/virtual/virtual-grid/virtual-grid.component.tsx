// <VirtualGrid>: the browse screens' poster grid, mounting only the rows near
// the viewport out of a library of thousands.
//
// The columns are auto-filled from the grid's own measured box, in <Grid>'s
// vocabulary (`min` / `columns` / `gap`), rather than computed by the caller
// against a fixed stage: a television is 1920 wide, a desktop window is
// whatever the user dragged it to, and a fixed column count on the second one
// runs the last tiles off the right edge.

import { useRef } from 'react';
import { View } from 'react-native';
import { clipStyles } from '#ui/components/organisms/virtual/clip';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { GridStrip } from './grid-strip.component';
import { useGridFocus } from './use-grid-focus.hook';
import { useGridLayout } from './use-grid-layout.hook';
import { useGridTravel } from './use-grid-travel.hook';
import { usePrefetchRows } from './use-prefetch-rows.hook';
import type { VirtualGridProps } from './virtual-grid-props';

const boxesDefinition = styles({
  noPointer: { pointerEvents: 'none' },
  viewport: { flex: true, minHeight: 0 },
});

/**
 * A vertically scrolling grid of auto-filled tiles, rendering only the rows near
 * the viewport.
 *
 * The strip is translated rather than scrolled, so nothing clips without this
 * component's `clipStyles.column` box.
 */
function VirtualGrid<T>({
  ratio = 1,
  gap = 24,
  px = 0,
  pt = 0,
  ...props
}: Readonly<VirtualGridProps<T>>) {
  const { data, art, style } = props;
  const clip = useStyles(clipStyles);
  const boxes = useStyles(boxesDefinition);
  const viewport = useRef<View>(null);
  const { geometry, metrics, onLayout } = useGridLayout({ ...props, ratio, gap, px });
  const { count: columns, cell, pitch } = geometry;
  const focus = useGridFocus({ ...props, count: metrics.count });
  const travel = useGridTravel({ ...props, viewport, focus, metrics, pitch });
  const { shown, wheeling } = travel;
  usePrefetchRows({ data, art, focusedRow: focus.focusedRow, shown, metrics, columns, cell });

  return (
    <View style={style ?? boxes.viewport} ref={viewport} onLayout={onLayout}>
      {/* Inert on the inner clip, not the viewport: the wheel listener lives on
          the viewport's node, and pointer-events none there would drop the pan
          events too. */}
      <View style={[clip.column, wheeling ? boxes.noPointer : null]}>
        {cell > 0 ? (
          <GridStrip {...props} {...{ geometry, metrics, focus, travel, gap, px, pt }} />
        ) : null}
      </View>
    </View>
  );
}

export type { GridRows } from './grid-rows';
export type { VirtualGridProps };
export { VirtualGrid };
