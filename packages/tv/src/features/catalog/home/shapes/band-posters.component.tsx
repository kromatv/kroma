import { entryId, entryPoster } from '@kromatv/core';
import { PosterCard, Rail } from '@kromatv/ui/kit';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import type { ShapeProps } from './shape-props';
import { PAGE_ROOM, postersAcross } from './tiles-across';

interface BandPostersProps extends ShapeProps {
  /** How many posters the page holds. */
  count: number;
  /** The focus moved to the title at this place. */
  onReach?: (index: number) => void;
  /** A poster took the focus. */
  onFocus?: () => void;
  /** A poster lost the focus. */
  onBlur?: () => void;
}

/** The posters at the foot of a band that a picture fills. */
export function BandPosters(props: Readonly<BandPostersProps>) {
  const { section, onHold, count, onReach, onFocus, onBlur } = props;
  const client = useClient();
  const tileOf = useHomeTile(onHold);
  const { width, ...row } = postersAcross(PAGE_ROOM, count);

  return (
    <Rail.Root onValueChange={onReach}>
      <Rail.List {...row}>
        {section.items.map((entry) => {
          const tile = tileOf(entry);
          return (
            <PosterCard
              key={entryId(entry)}
              {...tile}
              art={entryPoster(client, entry, width)}
              caption="fallback"
              onFocus={() => {
                tile.onFocus();
                onFocus?.();
              }}
              onBlur={onBlur}
            />
          );
        })}
      </Rail.List>
    </Rail.Root>
  );
}
