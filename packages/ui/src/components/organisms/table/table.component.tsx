import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import type { ResizableStorage } from '#ui/components/organisms/resizable';
import { useBreakpointStep, useStyleScope } from '#ui/core';
import { MEMBER_INSET } from '#ui/lib/focus-ring/ring-scope';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { Cell } from './table-cell.component';
import {
  breakpointMask,
  columnBox,
  fitHeadings,
  GridContext,
  minWidthOf,
  NO_COLUMNS,
  type TableColumn,
} from './table-columns';
import { type TableSectionProps, type TableVariant, useTable } from './table-context';
import { FRAME_RADIUS, Frame } from './table-frame.component';
import { useHeadingWidths } from './table-heading-widths.hook';
import { ResizeContext, useColumnLayout } from './table-layout';
import { Placed, parts } from './table-place';
import { Row } from './table-row.component';
import { nextSort, type SortColumn, SortContext, type TableSort } from './table-sort';

interface TableRootProps {
  /** Defaults to `framed`. */
  variant?: TableVariant;
  /** Names the table to assistive tech. Draws nothing. */
  label?: string;
  /** One entry per column, in the order the cells are written. Left out, every
   *  cell takes an equal share. When the `width`s and `min`s of the columns
   *  drawn, each at least its heading, add up to more than the room, the table
   *  scrolls sideways. */
  columns?: readonly TableColumn[];
  /** The columns the rows are ordered by, first key first. The table never
   *  reorders its own rows: they are the caller's. */
  sort?: readonly SortColumn[];
  /** Given, every heading whose column names one becomes the sort control. */
  onSortChange?: (next: readonly SortColumn[], details: { column: string }) => void;
  /** A press adds its column to the sort as the last tiebreak instead of
   *  replacing it. */
  multiple?: boolean;
  /** The sort can never be handed back empty: a press on the last column
   *  sorting turns it around rather than dropping it. */
  required?: boolean;
  /** Every heading but the last carries a seam at its trailing edge that the
   *  reader drags, or takes with the remote, to share the width out again.
   *  Needs `columns`. Pressing a seam twice, or holding it, gives every
   *  column back the width it was declared with. */
  resizable?: boolean;
  /** Keeps the dragged widths between visits under this key, one layout per
   *  set of columns the window draws. */
  autoSaveId?: string;
  /** Where `autoSaveId` writes. Defaults to `localStorage`, which is null off
   *  the web. */
  storage?: ResizableStorage | null;
  /** A DIRECT <Table.Header>, <Table.Body>, <Table.Footer> or <Table.Row> child. */
  children?: ReactNode;
}

function Root({
  variant = 'framed',
  label,
  columns,
  sort,
  onSortChange,
  multiple = false,
  required = false,
  resizable = false,
  autoSaveId,
  storage,
  children,
}: Readonly<TableRootProps>) {
  const sections = useMemo(() => parts(children), [children]);
  const places = useMemo(
    () =>
      sections.map((_, at) => ({
        variant,
        head: false,
        foot: false,
        ruled: at !== 0,
        at,
        of: sections.length,
      })),
    [variant, sections],
  );
  const declared = columns ?? NO_COLUMNS;
  const press = useStableCallback((column: string) => {
    onSortChange?.(nextSort(sort ?? NO_SORT, column, { multiple, required }), { column });
  });
  const sorting = useMemo<TableSort | null>(() => {
    if (!sort && !onSortChange) {
      return null;
    }
    return { columns: sort ?? NO_SORT, press: onSortChange ? press : null };
  }, [sort, onSortChange, press]);
  return (
    <SortContext value={sorting}>
      <GridScope columns={declared} resizable={resizable} autoSaveId={autoSaveId} storage={storage}>
        <RingScope placement="inside" corner={FRAME_RADIUS}>
          <Frame variant={variant} label={label}>
            <Placed places={places} items={sections} />
          </Frame>
        </RingScope>
      </GridScope>
    </SortContext>
  );
}

interface GridScopeProps {
  columns: readonly TableColumn[];
  resizable: boolean;
  autoSaveId: string | undefined;
  storage: ResizableStorage | null | undefined;
  children: ReactNode;
}

function GridScope({
  columns,
  resizable,
  autoSaveId,
  storage,
  children,
}: Readonly<GridScopeProps>) {
  const scope = useStyleScope();
  const step = useBreakpointStep(breakpointMask(columns));
  const { headings, fit } = useHeadingWidths();
  const sized = useMemo(() => fitHeadings(columns, headings), [columns, headings]);
  const layout = useColumnLayout({ columns: sized, step, resizable, autoSaveId, storage });
  const boxes = useMemo(() => sized.map((column) => columnBox(column, scope)), [sized, scope]);
  const dragged = layout.boxes ?? boxes;
  const value = useMemo(
    () => ({ columns: sized, boxes: dragged, step, minWidth: minWidthOf(sized, step), fit }),
    [sized, dragged, step, fit],
  );
  return (
    <ResizeContext value={layout.resize}>
      <GridContext value={value}>{children}</GridContext>
    </ResizeContext>
  );
}

const NO_SORT: readonly SortColumn[] = [];

type Band = 'head' | 'body' | 'foot';

const BAND = {
  head: { part: 'Header', bg: 'surface2', inset: false },
  body: { part: 'Body', bg: undefined, inset: true },
  foot: { part: 'Footer', bg: 'surface2', inset: false },
} as const;

function Section({ band, children }: Readonly<{ band: Band } & TableSectionProps>) {
  const { part, bg, inset } = BAND[band];
  const { variant, ruled } = useTable(part);
  const head = band === 'head';
  const foot = band === 'foot';
  const rows = useMemo(() => parts(children), [children]);
  const places = useMemo(
    () =>
      rows.map((_, at) => ({ variant, head, foot, ruled: ruled || at !== 0, at, of: rows.length })),
    [variant, head, foot, ruled, rows],
  );
  const framed = variant === 'framed';
  return (
    <Box
      role="rowgroup"
      bg={framed ? bg : undefined}
      px={framed ? MEMBER_INSET : undefined}
      pb={framed && inset ? MEMBER_INSET : undefined}
    >
      <Placed places={places} items={rows} />
    </Box>
  );
}

function Header({ children }: Readonly<TableSectionProps>) {
  return <Section band="head">{children}</Section>;
}

function Body({ children }: Readonly<TableSectionProps>) {
  return <Section band="body">{children}</Section>;
}

function Footer({ children }: Readonly<TableSectionProps>) {
  return <Section band="foot">{children}</Section>;
}

/**
 * Rows of the same shape.
 *
 * ```tsx
 * <Table.Root label="Modules" columns={[{ column: 'id' }, { width: 90 }]}>
 *   <Table.Header>
 *     <Table.Row>
 *       <Table.Cell>Module</Table.Cell>
 *       <Table.Cell>Port</Table.Cell>
 *     </Table.Row>
 *   </Table.Header>
 *   <Table.Body>
 *     <Table.Row>
 *       <Table.Cell>tv.kroma.torrents</Table.Cell>
 *       <Table.Cell>41310</Table.Cell>
 *     </Table.Row>
 *   </Table.Body>
 * </Table.Root>
 * ```
 */
const Table = { Root, Header, Body, Footer, Row, Cell };

export type { TableCellProps } from './table-cell.component';
export type { TableRowProps } from './table-row.component';
export type { SortDirection } from './table-sort';
export type { SortColumn, TableColumn, TableRootProps, TableSectionProps, TableVariant };
export { Table };
