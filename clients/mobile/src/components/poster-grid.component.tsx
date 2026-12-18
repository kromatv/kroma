// Responsive poster grid, sizing cards to fill the row exactly. It measures its
// own width rather than the window's: inside a <Screen> the horizontal
// safe-area insets are already consumed, and window-width math overflows.
//
// Rows are a known height, so the grid also knows where every item sits: it
// reports which rows are on screen without a cell ever having been measured.
// The cells recycle (FlashList), so a library of thousands costs a screenful.

import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import {
  type ReactElement,
  type Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  type GridGeometry,
  type ItemRange,
  rowOffset,
  visibleItems,
} from '#mobile/lib/grid-scroll';
import { gridMetrics, POSTER_GAP } from '#mobile/lib/poster-columns';
import { spacing, TAB_BAR_CLEARANCE } from '#mobile/lib/theme';
import { usePosterLabelHeight } from '#mobile/lib/poster-label';
import { type CardModel, PosterCard, posterHeight } from './cards';
import { GridFooter, type GridSection } from './grid-footer.component';

export interface PosterGridHandle {
  /** Scrolls the row holding `index` to just under the safe-area top. */
  scrollToItem(index: number): void;
}

export function PosterGrid({
  cards,
  header,
  footer,
  more,
  empty,
  refreshing,
  onRefresh,
  gutters,
  ref,
  onVisibleItems,
}: Readonly<{
  cards: CardModel[];
  header?: ReactElement;
  footer?: ReactElement;
  more?: GridSection;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
  gutters?: { left: number; right: number };
  ref?: Ref<PosterGridHandle>;
  /** The items whose rows are on screen, each time that changes. */
  onVisibleItems?: (items: ItemRange | null) => void;
}>) {
  const s = useStyles(sDefinition);

  const insets = useSafeAreaInsets();
  const [listW, setListW] = useState<number | null>(null);
  const [headerH, setHeaderH] = useState(0);
  const list = useRef<FlashListRef<CardModel>>(null);
  const scroll = useRef({ y: 0, height: 0 });
  const reported = useRef<ItemRange | null>(null);
  const pad = gutters ?? { left: spacing.md, right: spacing.md };
  const { cols, cardW } = gridMetrics(listW ?? 0, pad.left + pad.right);
  const labelH = usePosterLabelHeight();
  const geometry = useMemo<GridGeometry>(
    () => ({
      header: headerH,
      gap: spacing.md,
      rowH: posterHeight(cardW) + labelH,
      cols,
      count: cards.length,
    }),
    [headerH, cardW, labelH, cols, cards.length],
  );

  useImperativeHandle(ref, () => ({
    scrollToItem(index) {
      const offset = rowOffset(geometry, Math.floor(index / cols)) - insets.top - spacing.sm;
      list.current?.scrollToOffset({ offset: Math.max(0, offset), animated: false });
    },
  }));

  const spy = useCallback(() => {
    if (!onVisibleItems) {
      return;
    }
    const { y, height } = scroll.current;
    const next = height === 0 ? null : visibleItems(geometry, y + insets.top, y + height);
    const prev = reported.current;
    if (prev?.first === next?.first && prev?.last === next?.last) {
      return;
    }
    reported.current = next;
    onVisibleItems(next);
  }, [geometry, insets.top, onVisibleItems]);
  useEffect(() => spy(), [spy]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement } = e.nativeEvent;
    scroll.current = { y: contentOffset.y, height: layoutMeasurement.height };
    spy();
  };

  // The cells carry the gaps, half on each side, so the content padding is
  // the gutter less that half; the header undoes it to bleed edge to edge.
  const bleed = { marginStart: POSTER_GAP / 2 - pad.left, marginEnd: POSTER_GAP / 2 - pad.right };

  return (
    <FlashList
      ref={list}
      onLayout={(e) => {
        scroll.current.height = e.nativeEvent.layout.height;
        setListW(e.nativeEvent.layout.width);
      }}
      onScroll={onScroll}
      scrollEventThrottle={32}
      data={listW === null ? [] : cards}
      extraData={cardW}
      numColumns={cols}
      drawDistance={600}
      keyExtractor={(c) => c.key}
      renderItem={({ item }) => (
        <Box style={s.cell}>
          <PosterCard card={item} width={cardW} labelled />
        </Box>
      )}
      contentContainerStyle={{
        flexGrow: 1,
        paddingStart: pad.left - POSTER_GAP / 2,
        paddingEnd: pad.right - POSTER_GAP / 2,
        paddingBottom: TAB_BAR_CLEARANCE,
      }}
      ListHeaderComponent={
        header ? (
          <Box style={bleed} onLayout={(e) => setHeaderH(e.nativeEvent.layout.height)}>
            {header}
          </Box>
        ) : undefined
      }
      ListFooterComponent={
        <GridFooter footer={footer} more={more} bleed={bleed} cols={cols} cardW={cardW} />
      }
      ListEmptyComponent={listW === null ? undefined : empty}
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}

const sDefinition = styles({
  cell: { px: POSTER_GAP / 2, pb: spacing.md },
});
