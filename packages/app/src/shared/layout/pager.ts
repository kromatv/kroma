import type { LineKeys } from '@kromatv/ui/kit';

/** The page a horizontal pager rests nearest to at a scroll offset, held to the
 *  pages it has: an overscroll past either end reads as that end. */
export function pageAt(offset: number, pageWidth: number, count: number): number {
  if (pageWidth <= 0 || count <= 0) {
    return 0;
  }
  return Math.min(count - 1, Math.max(0, Math.round(offset / pageWidth)));
}

/** The page `by` pages on from `page`, round the ends: the first after the last, the last before the first. */
export function pageBy(page: number, by: number, count: number): number {
  return count > 0 ? (((page + by) % count) + count) % count : 0;
}

const ARROW_KEY = { left: 'ArrowLeft', right: 'ArrowRight' } as const;

/** How many pages a key turns a pager by: one back or one ahead for the arrows that walk a line, else none. */
export function arrowStep(key: string, { back, ahead }: Readonly<LineKeys>): number {
  if (key === ARROW_KEY[ahead]) {
    return 1;
  }
  return key === ARROW_KEY[back] ? -1 : 0;
}
