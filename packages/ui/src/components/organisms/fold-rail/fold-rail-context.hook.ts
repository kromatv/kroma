import { useTowardsEnd } from '#ui/lib/language/direction';
import type { PageMotion } from '#ui/lib/motion/page-motion.hook';
import { trackPages } from '#ui/lib/motion/page-track';
import { partContext } from '#ui/lib/parts/part-context';
import { cornersOf, type Folds, placesAt } from './folds';

interface FoldRailState {
  at: PageMotion['at'];
  folds: Folds;
  turnTo: (page: number) => void;
}

export const [FoldRailContext, useFoldRail] = partContext<FoldRailState>('FoldRail.Root');

/** The item that is open, apart from the rest of the row: a turn draws the two it changes. */
export const [OpenItemContext, useOpenItem] = partContext<number>('FoldRail.Root');

export const [ItemContext, useFoldRailItem] = partContext<{ index: number }>('FoldRail.Item');

/** Where the item `index` and what it holds go as the row is turned, in the reading direction. */
export function useFold(index: number) {
  const { at, folds } = useFoldRail('Item');
  const along = useTowardsEnd(1);
  const corners = cornersOf(folds, index);
  const track = (part: keyof ReturnType<typeof placesAt>, way = along) =>
    trackPages(at, corners, (page) => way * placesAt(folds, index, page)[part]);

  return {
    item: track('item'),
    cut: track('cut'),
    picture: track('picture'),
    folded: track('folded'),
    cover: track('cover', 1),
  };
}
