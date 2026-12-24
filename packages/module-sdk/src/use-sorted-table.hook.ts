// The headings carry the direction read off the QUERY rather than off
// `column.getIsSorted()`. A table instance keeps one identity for its whole
// life, so a heading read through it is a heading the React Compiler caches at
// mount and never recomputes, which is a frozen sort indicator on screen.

import {
  type ColumnDef,
  functionalUpdate,
  type OnChangeFn,
  type PaginationState,
  type RowData,
  type ReactTable,
  rowPaginationFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { useCallback, useMemo } from 'react';

export type SortDirection = 'asc' | 'desc';

export interface TableOrder<Key extends string = string> {
  sort: Key;
  dir: SortDirection;
}

export interface TableQuery<Key extends string = string> {
  page?: number;
  sort?: Key;
  dir?: SortDirection;
}

export interface TablePage {
  page: number;
  perPage: number;
  total: number;
}

export interface SortableColumn<Row, Key extends string = string> {
  sortKey: Key;
  labelKey?: string;
  valueField: keyof Row & string;
  ascendingFirst?: boolean;
  wide?: boolean;
}

export interface PlainColumn {
  id: string;
  labelKey?: string;
  valueField?: undefined;
  wide?: boolean;
}

export type SortedColumn<Row, Key extends string = string> = SortableColumn<Row, Key> | PlainColumn;

export interface TableHeading {
  id: string;
  labelKey?: string;
  wide?: boolean;
  sorted: SortDirection | false;
  onSortPress?: () => void;
}

export interface SortedTableOptions<Row, Key extends string, Query extends TableQuery<Key>> {
  columns: readonly SortedColumn<Row, Key>[];
  rows?: Row[];
  page?: TablePage;
  query: Query;
  onQueryChange: (next: Query) => void;
  defaultOrder: TableOrder<Key>;
  rowId?: (row: Row) => string;
}

const features = tableFeatures({ rowSortingFeature, rowPaginationFeature });

type SortedFeatures = typeof features;

export interface SortedTable<Row extends RowData> {
  table: ReactTable<SortedFeatures, Row>;
  headings: TableHeading[];
}

const NO_ROWS: never[] = [];
const NO_PAGE: TablePage = { page: 1, perPage: 0, total: 0 };

function orderIn<Key extends string>(
  query: TableQuery<Key>,
  fallback: TableOrder<Key>,
): TableOrder<Key> {
  return { sort: query.sort ?? fallback.sort, dir: query.dir ?? fallback.dir };
}

function sortingOf(order: TableOrder): SortingState {
  return [{ id: order.sort, desc: order.dir === 'desc' }];
}

function sortable<Row extends RowData, Key extends string>(
  column: SortedColumn<Row, Key>,
): column is SortableColumn<Row, Key> {
  return column.valueField !== undefined;
}

function idOf<Row extends RowData, Key extends string>(column: SortedColumn<Row, Key>): string {
  return sortable(column) ? column.sortKey : column.id;
}

function orderOf<Row extends RowData, Key extends string>(
  sorting: SortingState,
  columns: readonly SortedColumn<Row, Key>[],
  fallback: TableOrder<Key>,
): TableOrder<Key> {
  const first = sorting[0];
  const known = columns.filter(sortable).find((column) => column.sortKey === first?.id);
  if (!first || !known) {
    return fallback;
  }
  return { sort: known.sortKey, dir: first.desc ? 'desc' : 'asc' };
}

function definitionsOf<Row extends RowData, Key extends string>(
  columns: readonly SortedColumn<Row, Key>[],
): ColumnDef<SortedFeatures, Row>[] {
  return columns.map((column) => {
    if (!sortable(column)) {
      return { id: column.id, enableSorting: false };
    }
    const field = column.valueField;
    return {
      id: column.sortKey,
      accessorFn: (row: Row) => row[field],
      sortDescFirst: column.ascendingFirst !== true,
    };
  });
}

type Served<Row, Key extends string, Query extends TableQuery<Key>> = Pick<
  SortedTableOptions<Row, Key, Query>,
  'columns' | 'query' | 'onQueryChange' | 'defaultOrder'
>;

function useServedOrder<Row extends RowData, Key extends string, Query extends TableQuery<Key>>({
  columns,
  query,
  onQueryChange,
  defaultOrder,
}: Served<Row, Key, Query>) {
  const order = useMemo(() => orderIn(query, defaultOrder), [query, defaultOrder]);
  const sorting = useMemo(() => sortingOf(order), [order]);
  const onSortingChange: OnChangeFn<SortingState> = useCallback(
    (updater) => {
      const asked = orderOf(functionalUpdate(updater, sortingOf(order)), columns, defaultOrder);
      onQueryChange({ ...query, sort: asked.sort, dir: asked.dir, page: 1 });
    },
    [order, columns, defaultOrder, query, onQueryChange],
  );
  return { order, sorting, onSortingChange };
}

function useServedPage<Key extends string, Query extends TableQuery<Key>>(
  { page, perPage }: TablePage,
  query: Query,
  onQueryChange: (next: Query) => void,
) {
  const pagination = useMemo(
    () => ({ pageIndex: page - 1, pageSize: perPage > 0 ? perPage : 1 }),
    [page, perPage],
  );
  const onPaginationChange: OnChangeFn<PaginationState> = useCallback(
    (updater) => {
      onQueryChange({ ...query, page: functionalUpdate(updater, pagination).pageIndex + 1 });
    },
    [pagination, query, onQueryChange],
  );
  return { pagination, onPaginationChange };
}

function headingOf<Row extends RowData, Key extends string>(
  column: SortedColumn<Row, Key>,
  order: TableOrder<Key>,
  toggle: (id: string) => void,
): TableHeading {
  const id = idOf(column);
  return {
    id,
    labelKey: column.labelKey,
    wide: column.wide,
    sorted: order.sort === id ? order.dir : false,
    onSortPress: column.valueField ? () => toggle(id) : undefined,
  };
}

/**
 * A table ordered and paged by the server. The query stays authoritative, and a
 * new order asks for page 1 because page 4 of a different order is a different
 * list.
 */
export function useSortedTable<
  Row extends RowData,
  Key extends string,
  Query extends TableQuery<Key>,
>({
  rows = NO_ROWS,
  page = NO_PAGE,
  rowId,
  ...served
}: Readonly<SortedTableOptions<Row, Key, Query>>): SortedTable<Row> {
  const { columns, query, onQueryChange } = served;
  const { order, ...sorted } = useServedOrder(served);
  const { pagination, onPaginationChange } = useServedPage(page, query, onQueryChange);
  const definitions = useMemo(() => definitionsOf(columns), [columns]);
  const table = useTable<SortedFeatures, Row>({
    features,
    data: rows,
    columns: definitions,
    getRowId: rowId,
    manualSorting: true,
    manualPagination: true,
    enableSortingRemoval: false,
    rowCount: page.total,
    state: { sorting: sorted.sorting, pagination },
    onSortingChange: sorted.onSortingChange,
    onPaginationChange,
  });
  const headings = useMemo(
    () => columns.map((c) => headingOf(c, order, (id) => table.getColumn(id)?.toggleSorting())),
    [columns, order, table],
  );
  return { table, headings };
}
