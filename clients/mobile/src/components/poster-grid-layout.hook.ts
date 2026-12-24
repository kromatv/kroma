import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type GridGeometry, type ItemRange, visibleItems } from '#mobile/lib/grid-scroll';
import { gridMetrics, POSTER_GAP } from '#mobile/lib/poster-columns';
import { usePosterLabelHeight } from '#mobile/lib/poster-label';
import { spacing } from '#mobile/lib/theme';
import { posterHeight } from './cards';

export interface Gutters {
  left: number;
  right: number;
}

interface PosterGridOptions {
  count: number;
  gutters?: Gutters;
  onVisibleItems?: (items: ItemRange | null) => void;
  scrollY?: SharedValue<number>;
}

const PAGE_GUTTERS: Gutters = { left: spacing.md, right: spacing.md };

const sameRange = (a: ItemRange | null, b: ItemRange | null) =>
  a?.first === b?.first && a?.last === b?.last;

function useVisibleItems(
  geometry: GridGeometry,
  report: PosterGridOptions['onVisibleItems'],
): (seen: Partial<{ y: number; height: number }>) => void {
  const { top } = useSafeAreaInsets();
  const view = useRef({ y: 0, height: 0 });
  const reported = useRef<ItemRange | null>(null);
  const tell = useCallback(() => {
    const { y, height } = view.current;
    const items = visibleItems(geometry, y + top, y + height);
    if (report && !sameRange(items, reported.current)) {
      reported.current = items;
      report(items);
    }
  }, [geometry, top, report]);
  useEffect(() => tell(), [tell]);
  return (seen) => {
    Object.assign(view.current, seen);
    tell();
  };
}

// The cells carry the gaps, half on each side, so the content is padded by the
// gutter less that half. A block that bleeds edge to edge undoes it.
function paddingOf({ left, right }: Gutters) {
  const start = left - POSTER_GAP / 2;
  const end = right - POSTER_GAP / 2;
  return {
    content: { paddingStart: start, paddingEnd: end },
    bleed: { marginStart: -start, marginEnd: -end },
  };
}

/** Where every poster of a grid sits. The grid measures its own width, since
 *  inside a `<Screen>` the horizontal insets are already spent, and rows are a
 *  known height, so no cell is ever measured. `width` is null until then. */
export function usePosterGridLayout(options: PosterGridOptions) {
  const { count, gutters = PAGE_GUTTERS, onVisibleItems, scrollY } = options;
  const [width, setWidth] = useState<number | null>(null);
  const [header, setHeader] = useState(0);
  const { cols, cardW } = gridMetrics(width ?? 0, gutters.left + gutters.right);
  const rowH = posterHeight(cardW) + usePosterLabelHeight();
  const geometry = useMemo<GridGeometry>(
    () => ({ header, gap: spacing.md, rowH, cols, count }),
    [header, rowH, cols, count],
  );
  const see = useVisibleItems(geometry, onVisibleItems);
  return {
    measured: width !== null,
    geometry,
    cardW,
    ...paddingOf(gutters),
    onHeaderLayout: (e: LayoutChangeEvent) => setHeader(e.nativeEvent.layout.height),
    onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      see({ height: layout.height });
      setWidth(layout.width);
    },
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { y } = nativeEvent.contentOffset;
      scrollY?.set(y);
      see({ y, height: nativeEvent.layoutMeasurement.height });
    },
  };
}
