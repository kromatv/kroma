import type { ReactNode, Ref } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  View,
  type ViewStyle,
} from 'react-native';
import { clipStyles } from '#ui/components/organisms/virtual/clip';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { RING_ROOM } from '#ui/core/tokens';
import { scrollerBleeds } from '#ui/lib/input/input-kind';
import { useDirection } from '#ui/lib/language/direction';
import type { RowFade } from '#ui/lib/mask/row-fade';
import { useRowMask } from '#ui/lib/mask/row-mask.hook';
import { startInset } from './edge-scroll';

interface RailScrollerProps {
  scroller: Ref<ScrollView>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentStyle?: ViewStyle;
  pitch: number;
  range: number;
  edge: number;
  pull: number;
  fade: RowFade;
  oneByOne: boolean;
  children: ReactNode;
}

const s = styles({
  row: { row: true, align: 'center' },
  tiles: { row: true, align: 'flex-start' },
});

const rangeOf = (minWidth: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:range:${minWidth}`, { minWidth }, scope);

const frameOf = (room: number, pull: number, scope: StyleScope) =>
  sharedStyle(
    `virtual-rail:frame:${room}:${pull}`,
    { scrollSnapType: 'x mandatory', scrollPaddingInlineStart: room, marginHorizontal: -pull },
    scope,
  );

const edgeOf = (edge: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:edge:${edge}`, { paddingHorizontal: edge }, scope);

/** The room a pointer-driven row keeps before its first tile and after its last,
 * so their rings clear the scroller's sides: what the half-gap around a tile
 * leaves short of `RING_ROOM`. A translated row's clip already reaches past it. */
export function railEdge({ scoped, gap }: Readonly<{ scoped: boolean; gap: number }>): number {
  if (scoped || !scrollerBleeds()) {
    return 0;
  }
  return Math.max(0, RING_ROOM - gap / 2);
}

/** How far a row reaches past its box on each side: the room it keeps before
 * its first tile's art, so that art lines up with what sits above the row. A
 * translated row keeps only the half-gap around each tile. */
export function railPull({ scoped, gap }: Readonly<{ scoped: boolean; gap: number }>): number {
  return railEdge({ scoped, gap }) + gap / 2;
}

type RowSides = Pick<RailScrollerProps, 'contentStyle' | 'range' | 'edge' | 'pull' | 'fade'>;

function useRowStyles({ contentStyle, range, edge, pull, fade }: Readonly<RowSides>) {
  const scope = useStyleScope();
  const frame = frameOf(edge + startInset(contentStyle, useDirection()), pull, scope);
  const strip = rangeOf(range + edge * 2, scope);
  return {
    scroller: [frame, scrollerBleeds() && clipStyles.scroller, useRowMask(fade)],
    // The full row's width from the first frame: a hard fling bounces off the end of a range
    // that grows.
    content: [s.row, clipStyles.through, contentStyle, strip],
    tiles: [s.tiles, edgeOf(edge, scope)],
  };
}

/** The row a pointer or a finger scrolls: a real scroller, whose clip reaches
 * past the row above and below so a lifted tile keeps its ring and shadow, and
 * whose sides reach `pull` past the row's box, the room before the first tile's
 * art, so that art lines up with what sits above the row. */
export function RailScroller(props: Readonly<RailScrollerProps>) {
  const { scroller, onScroll, pitch, oneByOne, children } = props;
  const row = useRowStyles(props);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      snapToInterval={pitch}
      disableIntervalMomentum={oneByOne}
      decelerationRate="fast"
      style={row.scroller}
      contentContainerStyle={row.content}
    >
      <View style={row.tiles}>{children}</View>
    </ScrollView>
  );
}
