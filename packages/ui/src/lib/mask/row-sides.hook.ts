import { useDirection } from '#ui/lib/language/direction';
import type { RowFade } from './row-fade';

/** The ends of a row that fade, by where they are on the screen. */
export interface RowSides {
  left: boolean;
  right: boolean;
}

/** The sides of the screen a row's start and end are on, in the way the line runs. */
export function useRowSides({ start, end }: Readonly<Pick<RowFade, 'start' | 'end'>>): RowSides {
  return useDirection() === 'ltr' ? { left: start, right: end } : { left: end, right: start };
}
