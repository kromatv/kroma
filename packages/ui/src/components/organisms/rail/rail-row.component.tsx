// The two rows a <Rail.Root> can hold: the growing one it renders for plain
// tile children, and <Rail.List>, the windowed one.
//
// A rail mounts only what is reachable: benchmarked under CPU throttling,
// mounting every tile of a dozen home rails collapses frame rate, so the
// growing row starts with a screenful and grows as focus approaches its end,
// never unmounting what's already been reached (the navigator can only move to
// a node that exists).

import { NavigatorNode, NavigatorView } from '@kromatv/spatial-nav/react';
import { Children, isValidElement, type ReactElement, type ReactNode, useCallback } from 'react';
import { ScrollView, View, type ViewStyle } from 'react-native';
import { VirtualRail } from '#ui/components/organisms/virtual';
import { RING_ROOM } from '#ui/core/tokens';
import { useDirection } from '#ui/lib/language/direction';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusRail } from '#ui/lib/scroll/focus-scroll.component';
import { FocusScrollView } from '#ui/lib/scroll/focus-scroll-view.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useGrowingCount } from '#ui/lib/scroll/use-growing-count.hook';
import { useRail } from './rail-context';

const RAIL_CHUNK = 8;

interface RailListProps {
  /** Tile PITCH: the tile's own width plus the gap after it. The list
   *  positions tiles rather than laying them out, so it has to be told. */
  pitch: number;
  /** The row's height, for the same reason. Focus-ring room is added on top. */
  height: number;
  children: ReactNode;
}

// The cell IS the pitch and a tile fills it (every kit tile is width 100% by
// default), so the tile passes through untouched.
const asTile = (tile: ReactNode) => tile as ReactElement;

/**
 * The windowed row: only the tiles near the viewport exist, so a row of forty
 * costs what a row of eight costs. Worth it for a long row of uniform tiles; a
 * short strip (chips, cast faces) is cheaper mounted whole, which is what
 * `<Rail.Root>` renders for plain children.
 */
function List({ pitch, height, children }: Readonly<RailListProps>) {
  const { gap, inset, value, report } = useRail('List');
  const tiles = Children.toArray(children);
  const style = { height: height + RING_ROOM * 2 };
  // The list translates the whole content and parks the focused tile at the
  // content's origin, so the start inset keeps it off the screen edge; the end
  // one stops the last tile sitting flush against the other edge.
  const contentStyle = { paddingStart: inset, paddingEnd: inset, paddingVertical: RING_ROOM };
  return (
    <VirtualRail
      data={tiles}
      itemWidth={pitch}
      renderItem={asTile}
      gap={gap}
      style={style}
      contentStyle={contentStyle}
      index={value}
      onIndexChange={report}
    />
  );
}

function GrowingRow({
  grow: growing,
  children,
}: Readonly<{ grow: boolean; children: readonly ReactNode[] }>) {
  const { gap, inset, report } = useRail('Root');
  // `grow={false}` asks for the whole strip up front: one chunk big enough to
  // hold it, so `isNearEnd` never fires.
  const { count, isNearEnd, grow } = useGrowingCount(
    children.length,
    growing ? RAIL_CHUNK : children.length,
  );
  // Same rule as <Focusable>: no navigator above means this is a thumb (or a
  // bare web page), not a remote.
  const scoped = useInsideFocusScope();
  const rightToLeft = useDirection() === 'rtl';
  const rowStyle = { gap, paddingHorizontal: inset, paddingVertical: 12 };
  const reach = useStableCallback((index: number) => {
    report(index);
    if (isNearEnd(index)) {
      grow();
    }
  });

  // No navigator: a plain scrolled row. Everything mounts at once: the
  // unscoped rails are the short ones (chip strips, cast faces); a long
  // uniform row should use <Rail.List> and virtualise instead.
  if (!scoped) {
    return <ScrolledRow contentStyle={rowStyle}>{children}</ScrolledRow>;
  }

  return (
    <FocusRail
      // Keeps the focused tile off the very edge, so there is always a hint of
      // the next one.
      offsetFromStart={inset}
    >
      {/* The scroller scrolls; this is the row itself. A focus ring is drawn
          OUTSIDE the tile's box and a focused tile scales up, so it needs
          vertical room or the ring is clipped. */}
      <NavigatorView direction="horizontal" rightToLeft={rightToLeft} style={rowStyle}>
        {/* Each tile gets a node that DECLARES its position, and that is not
            ceremony: a rail's tiles arrive as the data does, so without a slot
            of its own a tile takes the place its registration fell in and
            Right walks the row in the order the server answered. */}
        {children.slice(0, count).map((child, index) => (
          // `onActive`, not `onFocus`: this node is a container, and its tile
          // is what takes the focus. A container asked for `onFocus` is a
          // focusable that can never be focused, and the remote dies on it.
          // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the row.
          <TileSlot key={index} index={index} onReach={reach}>
            {child as ReactElement}
          </TileSlot>
        ))}
      </NavigatorView>
    </FocusRail>
  );
}

function TileSlot({
  index,
  onReach,
  children,
}: Readonly<{ index: number; onReach: (index: number) => void; children: ReactElement }>) {
  const active = useCallback(() => onReach(index), [onReach, index]);
  return (
    <NavigatorNode index={index} onActive={active}>
      {children}
    </NavigatorNode>
  );
}

/** Plain tiles stacked in a column, scrolled up and down by the focus, a
 *  wheel or a finger, inside the height its parent gives it. */
function ColumnRow({ children }: Readonly<{ children: readonly ReactNode[] }>) {
  const { gap, inset, report } = useRail('Root');
  const scoped = useInsideFocusScope();
  const column = { gap, paddingVertical: inset, paddingHorizontal: RING_ROOM };
  return (
    <FocusScrollView style={SHRINK} contentContainerStyle={column}>
      {scoped ? (
        <NavigatorView direction="vertical" style={{ gap }}>
          {children.filter(isValidElement).map((child, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the column.
            <TileSlot key={index} index={index} onReach={report}>
              {child}
            </TileSlot>
          ))}
        </NavigatorView>
      ) : (
        <View style={{ gap }}>{children}</View>
      )}
    </FocusScrollView>
  );
}

const SHRINK = { flexShrink: 1 } as const;

function ScrolledRow({
  contentStyle,
  children,
}: Readonly<{ contentStyle: ViewStyle; children: ReactNode }>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={contentStyle}
    >
      {children}
    </ScrollView>
  );
}

export type { RailListProps };
export { ColumnRow, GrowingRow, List };
