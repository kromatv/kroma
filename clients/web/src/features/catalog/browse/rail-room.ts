import type { useBreakpoint } from '@kromatv/ui/kit';

type BreakpointName = ReturnType<typeof useBreakpoint>;

const RAIL_MIN_ITEMS = 24;
const RESERVE: Record<BreakpointName, number> = { base: 0, md: 48, lg: 32, tv: 24 };

interface Lettered {
  titles: readonly unknown[];
  letters: ReadonlySet<string>;
}

/** What a browse page keeps clear at its end for the A to Z rail, past its
 *  gutter, in px. None where no rail is drawn: on a phone, over few titles, or
 *  over titles that all start with one letter. */
export function railReserve(step: BreakpointName, { titles, letters }: Lettered): number {
  return titles.length >= RAIL_MIN_ITEMS && letters.size > 1 ? RESERVE[step] : 0;
}
