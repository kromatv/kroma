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
import { useStyles } from '#ui/core/styles';
import { RING_ROOM } from '#ui/core/tokens';
import { scrollerBleeds } from '#ui/lib/input/input-kind';
import { startInset } from './edge-scroll';

interface RailScrollerProps {
  scroller: Ref<ScrollView>;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentStyle?: ViewStyle;
  pitch: number;
  range: number;
  edge: number;
  children: ReactNode;
}

const sDefinition = styles({
  row: { row: true, align: 'center' },
});

const rangeOf = (minWidth: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:range:${minWidth}`, { minWidth }, scope);

const snapOf = (room: number, scope: StyleScope) =>
  sharedStyle(
    `virtual-rail:snap:${room}`,
    { scrollSnapType: 'x mandatory', scrollPaddingInlineStart: room },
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

/** The row a pointer or a finger scrolls: a real scroller, whose clip reaches
 * past the row above and below so a lifted tile keeps its ring and shadow. */
export function RailScroller({
  scroller,
  onScroll,
  contentStyle,
  pitch,
  range,
  edge,
  children,
}: Readonly<RailScrollerProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const clip = useStyles(clipStyles);

  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      onScroll={onScroll}
      scrollEventThrottle={16}
      snapToInterval={pitch}
      decelerationRate="fast"
      style={[snapOf(edge + startInset(contentStyle), scope), scrollerBleeds() && clip.scroller]}
      // The full row's width from the first frame: the scroll RANGE must not
      // grow with the mounted window, or a hard fling bounces off its end.
      contentContainerStyle={[s.row, clip.through, contentStyle, rangeOf(range + edge * 2, scope)]}
    >
      <View style={[s.row, edgeOf(edge, scope)]}>{children}</View>
    </ScrollView>
  );
}
