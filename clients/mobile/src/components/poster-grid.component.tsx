import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { type ReactElement, type Ref, useImperativeHandle, useRef } from 'react';
import type { SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type ItemRange, rowOffset } from '#mobile/lib/grid-scroll';
import { POSTER_GAP } from '#mobile/lib/poster-columns';
import { spacing, TAB_BAR_CLEARANCE } from '#mobile/lib/theme';
import { useUnderBar } from '#mobile/lib/bar-room.hook';
import { type CardModel, PosterCard } from './cards';
import { GridFooter, type GridSection } from './grid-footer.component';
import { type Gutters, usePosterGridLayout } from './poster-grid-layout.hook';

export interface PosterGridHandle {
  /** Scrolls the row holding `index` to just under the safe-area top. */
  scrollToItem(index: number): void;
}

interface PosterGridProps {
  cards: CardModel[];
  header?: ReactElement;
  footer?: ReactElement;
  more?: GridSection;
  empty?: ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
  gutters?: Gutters;
  ref?: Ref<PosterGridHandle>;
  /** Told how far the grid has scrolled, for what stands over it. */
  scrollY?: SharedValue<number>;
  /** The items whose rows are on screen, each time that changes. */
  onVisibleItems?: (items: ItemRange | null) => void;
}

const CONTENT = { flexGrow: 1, paddingBottom: TAB_BAR_CLEARANCE };

function useGridHandle(ref: PosterGridProps['ref'], offsetOf: (index: number) => number) {
  const list = useRef<FlashListRef<CardModel>>(null);
  const { top } = useSafeAreaInsets();
  useImperativeHandle(ref, () => ({
    scrollToItem(index) {
      const offset = Math.max(0, offsetOf(index) - top - spacing.sm);
      list.current?.scrollToOffset({ offset, animated: false });
    },
  }));
  return list;
}

/** Posters in rows filled exactly. The cells recycle, so a library of
 *  thousands costs a screenful. */
export function PosterGrid({ ref, ...props }: Readonly<PosterGridProps>) {
  const { cards, header, footer, more, empty, refreshing, onRefresh } = props;
  const layout = usePosterGridLayout({ ...props, count: cards.length });
  const { measured, geometry, cardW, bleed } = layout;
  const { cols } = geometry;
  const list = useGridHandle(ref, (index) => rowOffset(geometry, Math.floor(index / cols)));
  const head = { style: bleed, onLayout: layout.onHeaderLayout };
  return (
    <FlashList
      {...useUnderBar()}
      ref={list}
      onLayout={layout.onLayout}
      onScroll={layout.onScroll}
      scrollEventThrottle={32}
      data={measured ? cards : []}
      extraData={cardW}
      numColumns={cols}
      drawDistance={600}
      keyExtractor={(card) => card.key}
      renderItem={({ item }) => <Cell card={item} width={cardW} />}
      contentContainerStyle={{ ...CONTENT, ...layout.content }}
      ListHeaderComponent={header && <Box {...head}>{header}</Box>}
      ListFooterComponent={<GridFooter {...{ footer, more, bleed, cols, cardW }} />}
      ListEmptyComponent={measured ? empty : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    />
  );
}

function Cell({ card, width }: Readonly<{ card: CardModel; width: number }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.cell}>
      <PosterCard card={card} width={width} labelled />
    </Box>
  );
}

const sDefinition = styles({
  cell: { px: POSTER_GAP / 2, pb: spacing.md },
});
