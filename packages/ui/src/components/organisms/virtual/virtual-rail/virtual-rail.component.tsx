// Under a pointer or a finger the row is a REAL horizontal scroller and the
// platform owns every gesture: a vertical wheel chains to the page with its
// momentum intact, a sideways swipe or shift+wheel pans the row. Only under a
// D-pad, where no wheel exists, is the row translated by hand.
//
// A tile registers with the navigator wherever the row puts it and declares no
// slot of its own, so a tile mounting at the head of a sliding window would
// register LAST and walking left would die at the window's edge. The row
// therefore GROWS and never shrinks: tiles are mounted from the start of the
// data up to the furthest the selection has reached.

import { NavigatorView } from '@kromatv/spatial-nav/react';
import type { ReactElement } from 'react';
import { View, type ViewStyle } from 'react-native';
import { clipStyles } from '#ui/components/organisms/virtual/clip';
import { MovingStrip } from '#ui/components/organisms/virtual/moving-strip.component';
import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { horizontalInset, maxOffset } from './edge-scroll';
import { RailScroller, railEdge, railPull } from './rail-scroller.component';
import { railTiles } from './rail-tiles';
import { useRailEnds } from './use-rail-ends.hook';
import { useRailTravel } from './use-rail-travel.hook';
import { useRailGrid, useRailWindow } from './use-rail-window.hook';

const pulledOf = (pull: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:pull:${pull}`, { marginHorizontal: -pull }, scope);

// Every cell is the same box, so it is the same OBJECT: the tiles rebuild on
// every pan, and a fresh style per tile is a styleq cache miss on each of them.
const cellOf = (pitch: number, gap: number, scope: StyleScope) =>
  sharedStyle(
    `virtual-rail:cell:${pitch}:${gap}`,
    { width: pitch, paddingHorizontal: gap / 2, scrollSnapAlign: 'start' },
    scope,
  );

interface VirtualRailProps<T> {
  data: readonly T[];
  /** Tile pitch in pixels: the tile's own width PLUS the gap after it, stretched
   *  so a whole number of tiles fills the row. Tiles fill their cell. */
  itemWidth: number;
  renderItem: (item: T, index: number) => ReactElement;
  gap?: number;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  onEndReached?: () => void;
  /** Look-ahead kept past the selection, in TILES, before the row starts moving. */
  edgeMargin?: number;
  arrows?: boolean;
  /** A tile to bring to the row's start. */
  index?: number;
  /** The tile the row is on: the focused one under a D-pad, the first in view
   *  under a pointer or a finger. */
  onIndexChange?: (index: number) => void;
}

function useRail<T>(props: Readonly<VirtualRailProps<T>>) {
  const { data, itemWidth, renderItem, gap = 0, contentStyle } = props;
  const scope = useStyleScope();
  const scoped = useInsideFocusScope();
  const edge = railEdge({ scoped, gap });
  const pull = railPull({ scoped, gap });
  const inset = horizontalInset(contentStyle) + (edge - pull) * 2;
  const row = useRailWindow({ count: data.length, itemWidth, scoped, inset });
  const { motion, mounted } = row;
  const { select, scroll, page } = useRailTravel(motion, props);
  useRailGrid(motion);
  const cell = cellOf(motion.pitch, gap, scope);
  const tiles = railTiles({ data, mounted, renderItem, onFocus: select, cell });
  return { ...row, edge, pull, scroll, page, tiles, pulled: pulledOf(pull, scope) };
}

function VirtualRail<T>(props: Readonly<VirtualRailProps<T>>) {
  const { style, contentStyle, arrows = true } = props;
  const { motion, offset, width, tiles, edge, pull, pulled, measure, scroll, page } =
    useRail(props);
  const { scoped, count, pitch } = motion;
  const furthest = maxOffset(count, pitch, width);
  const at = { scoped, offset, furthest, width, arrows, onPage: page };
  const { ends, hoverProps } = useRailEnds(at);
  const { clip } = useStyles(clipStyles);

  return (
    <View style={style} onLayout={measure} {...hoverProps}>
      {scoped ? (
        <View style={clip}>
          <MovingStrip axis="x" offset={offset} style={[contentStyle, pulled]}>
            <NavigatorView direction="horizontal" rightToLeft={motion.dir === 'rtl'}>
              {tiles}
            </NavigatorView>
          </MovingStrip>
        </View>
      ) : (
        <RailScroller
          scroller={motion.scroller}
          onScroll={scroll}
          contentStyle={contentStyle}
          pitch={pitch}
          range={count * pitch}
          edge={edge}
          pull={pull}
        >
          {tiles}
        </RailScroller>
      )}
      {ends}
    </View>
  );
}

export type { VirtualRailProps };
export { VirtualRail };
