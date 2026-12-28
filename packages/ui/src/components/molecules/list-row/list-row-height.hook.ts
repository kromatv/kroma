import { useTypeScale } from '#ui/core';
import { useRowSize } from './list-group.component';
import { rowHeight } from './list-row-variants';

/** The height of a row with one line of words, for a list that recycles rows
 *  and has to know it before it draws them. It follows the reader's text size. */
export function useListRowHeight(): number {
  return rowHeight(useRowSize(), useTypeScale());
}
