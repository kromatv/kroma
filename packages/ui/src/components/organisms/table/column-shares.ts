import type { ViewStyle } from 'react-native';
import { FULL, type PanelSpec } from '#ui/components/organisms/resizable/resizable-layout';
import { space } from '#ui/core/tokens';
import { drawn, type GridColumn } from './table-columns';

interface MeasuredColumns {
  widths: readonly number[];
  room: number;
}

const FLOOR = space[14];

function shownColumns(columns: readonly GridColumn[], step: number): readonly number[] {
  return columns.flatMap((column, at) => (drawn(column, step) ? [at] : []));
}

function floorOf(column: GridColumn | undefined): number {
  const stated = column?.min ?? Math.min(column?.width ?? FLOOR, FLOOR);
  return Math.max(stated, column?.heading ?? 0);
}

function floorSpecs(columns: readonly GridColumn[], shown: readonly number[]): PanelSpec[] {
  return shown.map((at) => ({ minSize: `${floorOf(columns[at])}px` }));
}

function measuredColumns(widths: readonly number[], shown: readonly number[]): MeasuredColumns {
  const now = shown.map((at) => widths[at] ?? 0);
  return { widths: now, room: now.reduce((sum, width) => sum + width, 0) };
}

function sharesOf({ widths, room }: MeasuredColumns): readonly number[] {
  return widths.map((width) => (width / room) * FULL);
}

function sameShares(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((share, at) => share === b[at]);
}

function sharedBox(size: number, column: GridColumn): ViewStyle {
  const minWidth = Math.max(column.min ?? 0, column.heading);
  return { flexGrow: 0, flexShrink: 1, flexBasis: `${size}%`, minWidth };
}

function sharedBoxes(
  columns: readonly GridColumn[],
  shown: readonly number[],
  sizes: readonly number[],
): readonly ViewStyle[] {
  return columns.map((column, at) => sharedBox(sizes[shown.indexOf(at)] ?? 0, column));
}

export type { MeasuredColumns };
export { floorSpecs, measuredColumns, sameShares, sharedBoxes, sharesOf, shownColumns };
