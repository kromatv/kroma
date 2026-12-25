import { type StyleScope, sharedStyle, useStyleScope } from '#ui/core';
// <Rail>: a titled horizontal row of tiles, the backbone of the 10-foot home.
// A rail IS a row: the spatial navigator moves between rows vertically and
// inside one horizontally, so nothing needs measuring for that to hold.
//
// Yoga has no `order`, so the Root sorts its direct children once - the same
// shape <PageHeader> and <ListRow> take - and publishes the two measurements a
// heading and a row have to agree on through context.

import { type ReactNode, useMemo } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';

import { gutter, type TypeRole } from '#ui/core/tokens';
import { type ChangeDetails, defineControl, useControl } from '#ui/lib/control';
import { sortParts } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { RailContext, type RailOrientation, useRail } from './rail-context';
import { ColumnRow, GrowingRow, List } from './rail-row.component';

/**
 * A rail's gap between tiles. Tighter than what a focused tile puts outside
 * itself (it grows by its focus scale and then wears a ring RING_ROOM beyond
 * that), so a focused tile reaches over its neighbours - which is why the cell
 * holding the focus is lifted above them rather than fenced off from them.
 */
const RAIL_GAP = 16;

interface RailTitleProps {
  /** The heading's type role. The home rows run larger than the default h2. */
  variant?: TypeRole;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}

/** The row's heading, inset to the same gutter its first tile starts at. */

const insetOf = (paddingStart: number, scope: StyleScope) =>
  sharedStyle(`rail:inset:${paddingStart}`, { paddingStart }, scope);
function Title({ variant = 'h2', style, children }: Readonly<RailTitleProps>) {
  const scope = useStyleScope();

  const { inset } = useRail('Title');
  return (
    <Text variant={variant} style={[insetOf(inset, scope), style]}>
      {children}
    </Text>
  );
}

const railControl = defineControl('rail', {
  state: { value: 0 },
  reasons: [],
});

// The row moved to the tile itself, and draws nothing from its number.
const ON_SHOW = { isShown: true };

interface RailRootProps {
  /** The index of the tile the row is on: the focused one under a D-pad, and
   *  on a `<Rail.List>` the first in view under a pointer. Given, a
   *  `<Rail.List>` brings that tile to its start. */
  value?: number;
  defaultValue?: number;
  onValueChange?: (next: number, details: ChangeDetails) => void;
  /** `vertical` stacks plain tiles in a column that scrolls up and down inside
   *  the height its parent gives it. A `<Rail.List>` is always a row. */
  orientation?: RailOrientation;
  gap?: number;
  /** Defaults to the overscan-safe 10-foot gutter, applied inside the
   *  scroller so the first tile's focus ring is never clipped by the
   *  viewport edge. */
  inset?: number;
  /**
   * Mount every tile at once instead of a chunk at a time. The growing window
   * suits a rail of dozens of posters where only a few are ever visible; a
   * short strip of controls (e.g. sort + genre chips) should pass
   * `grow={false}` so it doesn't open showing just its first chunk. It says
   * nothing about a `<Rail.List>`, which windows itself.
   */
  grow?: boolean;
  /** A `<Rail.Title>` and a `<Rail.List>` must be DIRECT children to take
   *  their slot; every other child is a tile of the growing row. Given a
   *  `<Rail.List>`, it IS the row and stray tiles beside it are dropped. */
  children?: ReactNode;
}

function Root({
  gap = RAIL_GAP,
  inset = gutter.tv,
  grow = true,
  orientation = 'horizontal',
  children,
  ...props
}: Readonly<RailRootProps>) {
  const [{ value, setValue }] = useControl(railControl, props);
  const report = useStableCallback((index: number) => setValue(index, ON_SHOW));
  const ctx = useMemo(
    () => ({ gap, inset, orientation, value, report }),
    [gap, inset, orientation, value, report],
  );
  const [title, list, tiles] = sortParts(children, Title, List);
  const vertical = orientation === 'vertical';
  return (
    <RailContext value={ctx}>
      <Box gap={16} flex={vertical}>
        {title}
        {list.length > 0 ? list : <TileRow vertical={vertical} grow={grow} tiles={tiles} />}
      </Box>
    </RailContext>
  );
}

function TileRow({
  vertical,
  grow,
  tiles,
}: Readonly<{ vertical: boolean; grow: boolean; tiles: readonly ReactNode[] }>) {
  return vertical ? <ColumnRow>{tiles}</ColumnRow> : <GrowingRow grow={grow}>{tiles}</GrowingRow>;
}

/**
 * A titled horizontal row of tiles.
 *
 * ```tsx
 * <Rail.Root>
 *   <Rail.Title>Reprendre</Rail.Title>
 *   {cards}
 * </Rail.Root>
 *
 * <Rail.Root onValueChange={setCurrent}>
 *   <Rail.Title variant="subheadingTv">Reprendre</Rail.Title>
 *   <Rail.List pitch={320 + RAIL_GAP} height={180}>
 *     {cards}
 *   </Rail.List>
 * </Rail.Root>
 * ```
 */
const Rail = { Root, Title, List };

export type { RailListProps } from './rail-row.component';
export type { RailOrientation } from './rail-context';
export type { RailRootProps, RailTitleProps };
export { RAIL_GAP, Rail };
