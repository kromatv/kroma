import type { TextDirection } from '@kromatv/i18n';
import { createContext, use } from 'react';

interface Edges {
  right: number;
  left: number;
}

/** The column beside the screen where the system stacks its bars, as on a
 *  foldable iPhone: the edge it stands on and how wide it is, in points. */
export interface BarColumn {
  edge: 'left' | 'right';
  width: number;
}

/** The bar column the safe area reveals: an inset on one side only, on iOS,
 *  where a phone held sideways is inset on both and a tablet on neither. Null
 *  where the system draws its bars across the top and the bottom. */
export function barColumnOf(insets: Edges, os: string): BarColumn | null {
  if (os !== 'ios') {
    return null;
  }
  if (insets.right !== 0 && insets.left === 0) {
    return { edge: 'right', width: insets.right };
  }
  if (insets.left !== 0 && insets.right === 0) {
    return { edge: 'left', width: insets.left };
  }
  return null;
}

/** The side of a layout that the physical `edge` is, in `direction`: the
 *  column follows the hardware, so it stays on its edge in a language written
 *  right to left. */
export function logicalSide(edge: 'left' | 'right', direction: TextDirection): 'start' | 'end' {
  return (edge === 'left') === (direction === 'ltr') ? 'start' : 'end';
}

/** The bar column the tabs found, null where there is none. */
export const BarColumnContext = createContext<BarColumn | null>(null);

/** The bar column the tabs stand their bar in, null where there is none. */
export function useBarColumn(): BarColumn | null {
  return use(BarColumnContext);
}

/** How much of the room's start and end the navigation beside the page takes:
 *  a sidebar `width` at the start, and the bar `column` on its own side. */
export function roomBeside(
  width: number,
  column: BarColumn | null,
  direction: TextDirection,
): { start: number; end: number } {
  if (column === null) {
    return { start: width, end: 0 };
  }
  if (logicalSide(column.edge, direction) === 'start') {
    return { start: width + column.width, end: 0 };
  }
  return { start: width, end: column.width };
}

/** Which tab bar the tabs carry: one standing in the bar `column` where there
 *  is one, the pill under the page on a `narrow` screen, the sidebar beside it
 *  otherwise. */
export function tabBarKind({
  column,
  narrow,
}: Readonly<{ column: BarColumn | null; narrow: boolean }>): 'side' | 'pill' | 'sidebar' {
  if (column !== null) {
    return 'side';
  }
  return narrow ? 'pill' : 'sidebar';
}
