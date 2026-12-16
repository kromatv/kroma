import { rhythm } from '@kromatv/ui/kit';

/** How wide a poster is drawn in a page `pageWidth` wide: 3, 4 or 6 columns
 *  between gutters, never wider than the kit's card. */
export function posterWidth(pageWidth: number): number {
  let cols = 3;
  if (pageWidth >= 900) {
    cols = 6;
  } else if (pageWidth >= 600) {
    cols = 4;
  }
  return Math.min(rhythm.cardWidth, Math.floor((pageWidth - 16 * 2 - 12 * (cols - 1)) / cols));
}
