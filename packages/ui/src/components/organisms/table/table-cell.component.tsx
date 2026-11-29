import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { resolveStyles, type StyleScope, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { space } from '#ui/core/tokens';
import { CellText } from './table-cell-text.component';
import { drawn, FILL, lastDrawn, type TableGrid, useTableGrid } from './table-columns';
import { type TableVariant, useTable } from './table-context';
import { HeadCell } from './table-head-cell.component';

interface TableCellProps {
  /** A string is set in the table's own type, in the head's ink or the body's,
   *  and a string heading widens its column to fit; anything else is drawn as
   *  it was written. */
  children?: ReactNode;
}

const NO_GRID: Pick<TableGrid, 'columns' | 'boxes' | 'step'> = { columns: [], boxes: [], step: 0 };

function Cell({ children }: Readonly<TableCellProps>) {
  const { head, foot, variant, at, of } = useTable('Cell');
  const seat = useSeat(variant, at, of);
  if (!seat) {
    return null;
  }
  if (head) {
    return (
      <HeadCell at={at} column={seat.column} seat={seat}>
        {children}
      </HeadCell>
    );
  }
  return (
    <Box role="cell" style={[seat.box, seat.end, seat.pad]}>
      <CellText face={foot ? 'foot' : 'body'}>{children}</CellText>
    </Box>
  );
}

function useSeat(variant: TableVariant, at: number, of: number) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const grid = useTableGrid() ?? NO_GRID;
  const column = grid.columns[at];
  if (!drawn(column, grid.step)) {
    return null;
  }
  const pads = padsFor(variant, at !== lastDrawn(grid.columns, of, grid.step), scope);
  return {
    column,
    box: grid.boxes[at] ?? FILL,
    end: column?.align === 'end' ? s.end : null,
    ...pads,
  };
}

const sDefinition = styles({
  cell: { px: space[3], py: space[2], justify: 'center', overflow: 'hidden' },
  bleed: { mx: -space[3], my: -space[2] },
  cellPlain: { py: space[3], justify: 'center', overflow: 'hidden' },
  bleedPlain: { my: -space[3] },
  cellGutter: { py: space[3], pe: space[3], justify: 'center', overflow: 'hidden' },
  bleedGutter: { my: -space[3], me: -space[3] },
  end: { align: 'flex-end' },
});

function padsFor(variant: TableVariant, gutter: boolean, scope: StyleScope) {
  if (variant === 'framed') {
    return {
      pad: resolveStyles(sDefinition, scope).cell,
      bleed: resolveStyles(sDefinition, scope).bleed,
    };
  }
  return gutter
    ? {
        pad: resolveStyles(sDefinition, scope).cellGutter,
        bleed: resolveStyles(sDefinition, scope).bleedGutter,
      }
    : {
        pad: resolveStyles(sDefinition, scope).cellPlain,
        bleed: resolveStyles(sDefinition, scope).bleedPlain,
      };
}

export type { TableCellProps };
export { Cell };
