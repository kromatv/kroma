import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';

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
import { type ReactElement, useEffect, useRef, useState } from 'react';
import {
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  View,
  type ViewStyle,
} from 'react-native';
import { clipStyles, OVERSCAN } from '#ui/components/organisms/virtual/clip';
import { MovingStrip } from '#ui/components/organisms/virtual/moving-strip.component';

import { useStyles } from '#ui/core/styles';
import { useDirection } from '#ui/lib/language/direction';
import { FocusLiftView } from '#ui/lib/focus/focus-lift';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusReporter } from '#ui/lib/focus/focus-report';
import { keyedEdges, pointerControls } from '#ui/lib/input/input-kind';
import { useKeyGrace } from '#ui/lib/keys/key-grace.hook';
import { lineScrollX } from '#ui/lib/scroll/line-scroll';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useHover } from '#ui/lib/pointer/use-hover.hook';
import { edgeScrollOffset, fitPitch, horizontalInset, maxOffset } from './edge-scroll';
import { type RailMotion, moveRail } from './move-rail';
import { edgeWidth, RailEdge } from './rail-edge.component';
import { useRailIndex } from './rail-index.hook';
import { RailScroller, railEdge, railPull } from './rail-scroller.component';

const pulledOf = (pull: number, scope: StyleScope) =>
  sharedStyle(`virtual-rail:pull:${pull}`, { marginHorizontal: -pull }, scope);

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

function VirtualRail<T>({
  data,
  itemWidth,
  renderItem,
  gap = 0,
  style,
  contentStyle,
  onEndReached,
  edgeMargin = 1,
  arrows = true,
  index: wanted,
  onIndexChange,
}: Readonly<VirtualRailProps<T>>) {
  const clipStylesScoped = useStyles(clipStyles);

  const scope = useStyleScope();

  const scoped = useInsideFocusScope();
  const dir = useDirection();
  const rightToLeft = dir === 'rtl';
  const scroller = useRef<ScrollView | null>(null);
  const [offset, setOffset] = useState(0);
  const [reach, setReach] = useState(OVERSCAN);
  const { hovered, hoverProps } = useHover();

  // The offset is state (the fades render from it) and a ref (a scroll event
  // delivers faster than React commits).
  const at = useRef(0);
  const measured = useRef(0);
  const keyed = useKeyGrace(scoped);

  const count = data.length;
  const ringEdge = railEdge({ scoped, gap });
  const pull = railPull({ scoped, gap });
  const contentInset = horizontalInset(contentStyle) + (ringEdge - pull) * 2;
  const [width, setWidth] = useState(0);
  // Everything below counts in PITCHES. Derived rather than state: a pitch cached
  // at layout goes stale when `itemWidth` changes without a resize, and an
  // off-grid offset is never corrected once it sits inside the margin window.
  const pitch = scoped && width > 0 ? fitPitch(itemWidth, width) : itemWidth;
  const edge = edgeWidth(width);

  // Bounded by the data at render rather than here, because the data can arrive
  // after the row has already reached past it.
  const grow = (index: number) => setReach((prev) => Math.max(prev, index));

  const motion: RailMotion = {
    scoped,
    count,
    pitch,
    measured,
    at,
    scroller,
    dir,
    setOffset,
    grow,
  };

  const report = useRailIndex({
    index: wanted,
    onIndexChange,
    bring: (tile) => moveRail(motion, tile * pitch),
  });

  // Stable, so the tiles never rebuild when the row grows: one function,
  // always seeing the current pitch and count. Not `useEffectEvent`, whose new
  // closure per render moves every tile's `onFocus` and rebuilds the row.
  const select = useStableCallback((index: number) => {
    grow(index + OVERSCAN);
    if (index >= count - 1 - OVERSCAN) {
      onEndReached?.();
    }
    // A real scroller owns its position: the browser reveals a tab-focused
    // tile itself, and a tap must not yank the row out from under the finger.
    if (!scoped) {
      return;
    }
    report(index);
    // Only a PRESS moves the row: the navigator focuses whatever the cursor
    // enters, so scrolling on every focus change made the row creep sideways
    // under a wandering pointer.
    if (!keyed()) {
      return;
    }
    at.current = edgeScrollOffset({
      offset: at.current,
      index,
      itemSize: pitch,
      viewport: measured.current,
      count,
      margin: edgeMargin * pitch,
    });
    setOffset(at.current);
  });

  const onRailScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = Math.round(lineScrollX(event.nativeEvent.contentOffset.x, dir));
    at.current = x;
    setOffset(x);
    report(Math.round(x / pitch));
    grow(Math.ceil((x + measured.current) / pitch) + OVERSCAN);
    if (x >= maxOffset(count, pitch, measured.current) - OVERSCAN * pitch) {
      onEndReached?.();
    }
  };

  // A screenful less a tile, so the row overlaps itself by one. In PITCHES:
  // paging by the authored width left the row a fraction of a tile out of step.
  const page = (direction: 1 | -1) => {
    const target = moveRail(
      motion,
      at.current + direction * Math.max(pitch, measured.current - pitch),
    );
    if (scoped) {
      report(Math.round(target / pitch));
    }
  };

  const onLayout = (e: LayoutChangeEvent) => {
    // The CONTENT strip, not the outer view `onLayout` measures: the tiles are
    // laid out inside `contentStyle`'s horizontal padding, and the width the
    // pitch divides has to be the same box.
    const next = Math.max(0, e.nativeEvent.layout.width - contentInset);
    measured.current = next;
    setWidth((prev) => (prev === next ? prev : next));
    grow(Math.ceil(next / itemWidth) + OVERSCAN);
  };

  // A new pitch puts the row off its own grid, and nothing else will put it back:
  // `edgeScrollOffset` leaves an offset alone while it sits inside the margin.
  useEffect(() => {
    const furthest = maxOffset(count, pitch, measured.current);
    const snapped = Math.round(
      Math.min(furthest, Math.max(0, Math.round(at.current / pitch) * pitch)),
    );
    if (snapped === at.current) {
      return;
    }
    at.current = snapped;
    setOffset(snapped);
    scroller.current?.scrollTo({ x: lineScrollX(snapped, dir), animated: false });
  }, [pitch, count, dir]);

  const mounted = Math.min(count, reach + 1);
  // Every cell is the same box, so it is the same OBJECT: the tiles rebuild on
  // every pan, and a fresh style per tile is a styleq cache miss on each of them.
  const cell = sharedStyle(
    `virtual-rail:cell:${pitch}:${gap}`,
    {
      width: pitch,
      paddingHorizontal: gap / 2,
      scrollSnapAlign: 'start',
    },
    scope,
  );
  const tiles: ReactElement[] = [];
  for (let next = 0; next < mounted; next += 1) {
    const index = next;
    const item = data[index];
    if (item === undefined) {
      continue;
    }
    tiles.push(
      <FocusLiftView key={index} style={cell}>
        <FocusReporter onFocus={select} index={index}>
          {renderItem(item, index)}
        </FocusReporter>
      </FocusLiftView>,
    );
  }

  const furthest = maxOffset(count, pitch, width);
  const arrowsOn = pointerControls(arrows);
  const buttonsUp = arrowsOn && hovered;
  const fadeOn = scoped || buttonsUp;
  const fadeStart = fadeOn && offset > 1;
  const fadeEnd = fadeOn && offset < furthest - 1;

  return (
    <View style={style} onLayout={onLayout} {...hoverProps}>
      {scoped ? (
        <View style={clipStylesScoped.clip}>
          <MovingStrip axis="x" offset={offset} style={[contentStyle, pulledOf(pull, scope)]}>
            <NavigatorView direction="horizontal" rightToLeft={rightToLeft}>
              {tiles}
            </NavigatorView>
          </MovingStrip>
        </View>
      ) : (
        <RailScroller
          scroller={scroller}
          onScroll={onRailScroll}
          contentStyle={contentStyle}
          pitch={pitch}
          range={count * pitch}
          edge={ringEdge}
          pull={pull}
        >
          {tiles}
        </RailScroller>
      )}
      {/* Mounted whether shown or not, so the control fades rather than appears. */}
      {arrowsOn || keyedEdges(scoped) ? (
        <>
          <RailEdge
            side="start"
            shown={fadeStart}
            arrow={buttonsUp}
            onPress={() => page(-1)}
            width={edge}
          />
          <RailEdge
            side="end"
            shown={fadeEnd}
            arrow={buttonsUp}
            onPress={() => page(1)}
            width={edge}
          />
        </>
      ) : null}
    </View>
  );
}

export type { VirtualRailProps };
export { VirtualRail };
