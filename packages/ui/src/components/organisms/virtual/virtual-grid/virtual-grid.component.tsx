import { useRef } from 'react';
import { View } from 'react-native';
import { clipStyles, FOCUS_BLEED } from '#ui/components/organisms/virtual/clip';
import { styles } from '#ui/core';
import { StripScroller } from '#ui/lib/scroll/strip-scroller.component';
import { GridStrip } from './grid-strip.component';
import { useGridFocus } from './use-grid-focus.hook';
import { useGridLayout } from './use-grid-layout.hook';
import { useGridTravel } from './use-grid-travel.hook';
import { usePrefetchRows } from './use-prefetch-rows.hook';
import type { VirtualGridProps } from './virtual-grid-props';

const boxes = styles({
  viewport: { flex: true, minHeight: 0 },
  inset: { pe: FOCUS_BLEED, pb: FOCUS_BLEED, ps: FOCUS_BLEED },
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
  const viewport = useRef<View>(null);
  const { geometry, metrics, onLayout } = useGridLayout({ ...props, ratio, gap, px, pt });
  const { count: columns, cell } = geometry;
  const focus = useGridFocus({ ...props, count: metrics.count });
  const { shown, scroll } = useGridTravel({ ...props, focus, metrics });
  const grid = { geometry, metrics, focus, shown, gap, px, pt };
  usePrefetchRows({ data, art, focusedRow: focus.focusedRow, shown, metrics, columns, cell });

  return (
    <View style={style ?? boxes.viewport} ref={viewport} onLayout={onLayout}>
      <View style={clipStyles.column}>
        {cell > 0 ? (
          <StripScroller axis="y" {...scroll} surface={viewport} inset={boxes.inset}>
            {(strip) => <GridStrip {...props} {...grid} strip={strip} />}
          </StripScroller>
        ) : null}
      </View>
    </View>
  );
}

export type { GridRows } from './grid-rows';
export type { GridHandle } from './virtual-grid-props';
export type { VirtualGridProps };
export { VirtualGrid };
