import { a11ySort } from '#ui/lib/a11y/a11y';
import { createContext, useContext } from 'react';
import type { IconName } from '#ui/lib/icons/glyph';

type SortDirection = 'asc' | 'desc';

/**
 * One column of the sort, and which way it runs. The array's ORDER is the
 * priority: the first entry orders the rows, the next breaks its ties.
 */
interface SortColumn {
  column: string;
  direction: SortDirection;
}

type SortState = SortDirection | 'none';

interface SortPlace {
  direction: SortDirection;
  rank: number;
}

interface TableSort {
  columns: readonly SortColumn[];
  press: ((column: string) => void) | null;
}

const SortContext = createContext<TableSort | null>(null);

function useTableSort(): TableSort | null {
  return useContext(SortContext);
}

const NEXT_DIRECTION = {
  none: 'asc',
  asc: 'desc',
  desc: null,
} as const satisfies Record<SortState, SortDirection | null>;

const SORT_GLYPH = {
  none: 'arrows-sort',
  asc: 'arrow-narrow-up',
  desc: 'arrow-narrow-down',
} as const satisfies Record<SortState, IconName>;

const ARIA_SORT = {
  none: 'none',
  asc: 'ascending',
  desc: 'descending',
} as const satisfies Record<SortState, string>;

function sortPlace(columns: readonly SortColumn[], column: string): SortPlace | null {
  const at = columns.findIndex((entry) => entry.column === column);
  const found = columns[at];
  return found ? { direction: found.direction, rank: at + 1 } : null;
}

interface SortRules {
  multiple: boolean;
  required: boolean;
}

function placed(columns: readonly SortColumn[], next: SortColumn): readonly SortColumn[] {
  return sortPlace(columns, next.column)
    ? columns.map((entry) => (entry.column === next.column ? next : entry))
    : [...columns, next];
}

function nextSort(
  columns: readonly SortColumn[],
  column: string,
  { multiple, required }: SortRules,
): readonly SortColumn[] {
  const kept = multiple ? columns : [];
  const others = kept.filter((entry) => entry.column !== column);
  const before = sortPlace(columns, column)?.direction ?? 'none';
  const direction = NEXT_DIRECTION[before] ?? (required && others.length === 0 ? 'asc' : null);
  return direction ? placed(kept, { column, direction }) : others;
}

/** React Native has no sort claim and no screen reader on those platforms reads
 *  one, so the rank a heading DRAWS is what reaches assistive tech there. */
function sortClaim(state: SortState): { 'aria-sort'?: string } {
  return a11ySort(ARIA_SORT[state]);
}

export type { SortColumn, SortDirection, SortPlace, TableSort };
export { nextSort, SORT_GLYPH, SortContext, sortClaim, sortPlace, useTableSort };
