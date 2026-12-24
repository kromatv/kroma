import { useSettledRow } from './settled-row.hook';

/** The row a grid's mounted window trails behind the focus: one row at most, so
 *  a press moves the focus before the next row mounts, and a held key mounts a
 *  row for each press instead of a page at once. */
export function useTrailingRow(focused: number, settleMs: number): number {
  const settled = useSettledRow(focused, settleMs);
  return Math.min(focused + 1, Math.max(focused - 1, settled));
}
