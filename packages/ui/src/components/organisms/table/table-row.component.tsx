import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useMemo,
} from 'react';
import type { Role } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import type { Radius } from '#ui/core/tokens/layout';
import { useFrameCorner } from './frame-corner.hook';
import { useTable } from './table-context';
import { Placed, parts } from './table-place';
import { rowRoom } from './table-room';

interface TableRowProps {
  /** Render onto the one element the children name, so a row that goes
   *  somewhere is a real link. The row keeps its `role="row"`. */
  asChild?: boolean;
  /** Paints the row as picked; the checkbox in it is what assistive tech hears. */
  selected?: boolean;
  /** Under `asChild`, what a press does where the platform draws its own
   *  pressable instead of the element: a phone, a television. */
  onPress?: () => void;
  /** A DIRECT <Table.Cell> child per column. Under `asChild` it is instead the
   *  one element the row renders as, whose own children are the cells. */
  children?: ReactNode;
}

type RowHost = ReactElement<{ children?: ReactNode; role?: Role }>;

function hostOf(children: ReactNode): RowHost {
  const host = Children.only(children);
  if (!isValidElement<{ children?: ReactNode; role?: Role }>(host)) {
    throw new Error('asChild needs exactly one element child');
  }
  return host;
}

function Row({ asChild = false, selected, onPress, children }: Readonly<TableRowProps>) {
  const scope = useStyleScope();
  const { variant, head, foot, ruled } = useTable('Row');
  const corner = useFrameCorner(variant);
  const host = asChild ? hostOf(children) : null;
  const cells = useMemo(() => parts(host ? host.props.children : children), [host, children]);
  const places = cells.map((_, at) => ({ variant, head, foot, ruled, at, of: cells.length }));
  const paint = [s.row, roomStyle(corner, scope), selected ? s.selected : null];
  const face = (
    <>
      {ruled ? <Box pointerEvents="none" style={[s.rule, ruleReach(corner, scope)]} /> : null}
      <Placed places={places} items={cells} />
    </>
  );
  if (!host) {
    return (
      <Box role="row" style={paint}>
        {face}
      </Box>
    );
  }
  return (
    <Focusable asChild states={ROW_STATES} style={paint} onPress={onPress}>
      {cloneElement(host, { role: 'row', children: face })}
    </Focusable>
  );
}

const ROW_STATES = { hover: { bg: 'tint/7' }, press: { bg: 'tint/12' } } as const;

const s = styles({
  row: { row: true, position: 'relative' },
  selected: { bg: 'accent/10' },
  rule: { position: 'absolute', top: 0, h: 1, bg: 'border' },
});

const ruleReach = (corner: Radius, scope: StyleScope) =>
  sharedStyle(`table:rule:${corner}`, { start: corner, end: corner }, scope);

function roomStyle(corner: Radius, scope: StyleScope) {
  const room = rowRoom(corner);
  return sharedStyle(`table:room:${corner}`, { paddingStart: room, paddingEnd: room }, scope);
}

export type { TableRowProps };
export { Row };
