// The row grows and never shrinks: a tile mounting at the head of a sliding window would register
// last, and walking left would die there.

import { NavigatorView } from '@kromatv/spatial-nav/react';
import { type ReactElement, useRef } from 'react';
import { View, type ViewStyle } from 'react-native';
import { clipStyles, FOCUS_BLEED } from '#ui/components/organisms/virtual/clip';
import { MovingStrip } from '#ui/components/organisms/virtual/moving-strip.component';
import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { RowClip } from '#ui/lib/mask/row-clip.component';
import { StripScroller } from '#ui/lib/scroll/strip-scroller.component';
import { horizontalInset, maxOffset } from './edge-scroll';
import { RailScroller, railEdge, railPull } from './rail-scroller.component';
import { railTiles } from './rail-tiles';
import { useRailEnds } from './use-rail-ends.hook';
import { useRailTravel } from './use-rail-travel.hook';
import { useRailGrid, useRailWindow } from './use-rail-window.hook';

const INSET: ViewStyle = { padding: FOCUS_BLEED };

const pulledOf = (pull: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:pull:${pull}`, { marginHorizontal: -pull }, scope);

interface Cell {
  pitch: number;
  gap: number;
  stop: 'normal' | 'always';
}

// One object for every cell: a fresh style per tile misses the style cache on each pan.
const cellOf = ({ pitch, gap, stop }: Cell, scope: StyleScope) =>
  sharedStyle(
    `virtual-rail:cell:${pitch}:${gap}:${stop}`,
    { width: pitch, paddingHorizontal: gap / 2, scrollSnapAlign: 'start', scrollSnapStop: stop },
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
  /** A swipe goes to the next tile and no further, however fast it is. */
  oneByOne?: boolean;
  /** A tile to bring to the row's start. */
  index?: number;
  /** The tile the row is on: the focused one under a D-pad, the first in view
   *  under a pointer or a finger. */
  onIndexChange?: (index: number) => void;
}

function useRail<T>(props: Readonly<VirtualRailProps<T>>) {
  const { data, itemWidth, renderItem, gap = 0, contentStyle, oneByOne } = props;
  const scope = useStyleScope();
  const scoped = useInsideFocusScope();
  const edge = railEdge({ scoped, gap });
  const pull = railPull({ scoped, gap });
  const inset = horizontalInset(contentStyle) + (edge - pull) * 2;
  const row = useRailWindow({ count: data.length, itemWidth, scoped, inset });
  const { motion, mounted } = row;
  const { select, scroll, turn, page } = useRailTravel(motion, props);
  useRailGrid(motion);
  const stop = oneByOne ? 'always' : 'normal';
  const cell = cellOf({ pitch: motion.pitch, gap, stop }, scope);
  const tiles = railTiles({ data, mounted, renderItem, onFocus: select, cell });
  return { ...row, edge, pull, scroll, turn, page, tiles, pulled: pulledOf(pull, scope) };
}

function VirtualRail<T>(props: Readonly<VirtualRailProps<T>>) {
  const { style, contentStyle, arrows = true, oneByOne = false } = props;
  const { motion, offset, width, tiles, edge, pull, pulled, measure, scroll, turn, page } =
    useRail(props);
  const surface = useRef<View>(null);
  const { scoped, count, pitch } = motion;
  const furthest = maxOffset(count, pitch, width);
  const reach = scoped ? FOCUS_BLEED : pull;
  const at = { scoped, offset, furthest, width, reach, arrows, onPage: page };
  const { arrowEnds, fade, hoverProps } = useRailEnds(at);

  return (
    <View ref={surface} style={style} onLayout={measure} {...hoverProps}>
      {scoped ? (
        <RowClip fade={fade} style={clipStyles.clip}>
          <StripScroller
            axis="x"
            offset={offset}
            reach={furthest}
            surface={surface}
            inset={INSET}
            onTravel={turn}
          >
            {(strip) => (
              <MovingStrip axis="x" {...strip} style={[contentStyle, pulled]}>
                <NavigatorView direction="horizontal" rightToLeft={motion.dir === 'rtl'}>
                  {tiles}
                </NavigatorView>
              </MovingStrip>
            )}
          </StripScroller>
        </RowClip>
      ) : (
        <RailScroller
          scroller={motion.scroller}
          onScroll={scroll}
          contentStyle={contentStyle}
          pitch={pitch}
          range={count * pitch}
          edge={edge}
          pull={pull}
          fade={fade}
          oneByOne={oneByOne}
        >
          {tiles}
        </RailScroller>
      )}
      {arrowEnds}
    </View>
  );
}

export type { VirtualRailProps };
export { VirtualRail };
