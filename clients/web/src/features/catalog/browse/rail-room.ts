const RAIL_MIN_ITEMS = 24;

interface RailRoom {
  wide: boolean;
  titles: number;
  letters: number;
}

/** Whether the browse grid draws its A to Z rail: on a page wide enough for it,
 *  over enough titles spread across more than one letter. */
export function showsRail({ wide, titles, letters }: RailRoom): boolean {
  return wide && titles >= RAIL_MIN_ITEMS && letters > 1;
}
