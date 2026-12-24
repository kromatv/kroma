import { useSettledRow } from './settled-row.hook';

/** The row a grid's mounted window trails behind the focus, caught up once presses settle. */
export function useTrailingRow(focused: number, settleMs: number): number {
  return useSettledRow(focused, settleMs);
}
