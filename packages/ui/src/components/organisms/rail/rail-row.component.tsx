// Mounts a screenful, then grows: every tile of a dozen rails at once collapses the frame rate.
// Never unmounts, as the navigator can only move to a node that exists.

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
import { ScrollEdge } from '#ui/lib/scroll/scroll-edge.component';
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
  // The list parks the focused tile at the content's origin, so the start inset keeps it off the
  // screen's edge.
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

function chunkOf(grow: boolean | number, total: number): number {
  if (grow === false) {
    return total;
  }
  return grow === true ? RAIL_CHUNK : grow;
}

function GrowingRow({
  grow: growing,
  children,
}: Readonly<{ grow: boolean | number; children: readonly ReactNode[] }>) {
  const { gap, inset, report } = useRail('Root');
  const chunk = chunkOf(growing, children.length);
  const { count, isNearEnd, grow, hasMore } = useGrowingCount(children.length, chunk);
  const isWanted = (index: number) =>
    typeof growing === 'number' ? index + chunk >= count : isNearEnd(index);
  const scoped = useInsideFocusScope();
  const rightToLeft = useDirection() === 'rtl';
  const rowStyle = { gap, paddingHorizontal: inset, paddingVertical: 12 };
  const reach = useStableCallback((index: number) => {
    report(index);
    if (isWanted(index)) {
      grow();
    }
  });

  if (!scoped) {
    return <ScrolledRow contentStyle={rowStyle}>{children}</ScrolledRow>;
  }

  return (
    <FocusRail offsetFromStart={inset}>
      {/* The focus ring and a focused tile's growth need vertical room, or they are clipped. */}
      <NavigatorView direction="horizontal" rightToLeft={rightToLeft} style={rowStyle}>
        {/* Each tile declares its position: tiles arrive with the data, and Right would walk them
            in the order the server answered. */}
        {children.slice(0, count).map((child, index) => (
          // `onActive`: with `onFocus` this container would be a focusable that can never be
          // focused, and the remote dies on it.
          // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the row.
          <TileSlot key={index} index={index} onReach={reach}>
            {child as ReactElement}
          </TileSlot>
        ))}
        {hasMore ? <ScrollEdge axis="x" onNear={grow} /> : null}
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
