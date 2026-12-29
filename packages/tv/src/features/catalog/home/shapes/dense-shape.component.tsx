import { entryPoster } from '@kromatv/core';
import { PosterCard } from '@kromatv/ui/kit';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import type { ShapeProps } from './shape-props';
import { TileGrid } from './tile-grid.component';
import { PAGE_ROOM, tilesAcross } from './tiles-across';

const COLUMNS = 10;
const POSTER_W = tilesAcross(PAGE_ROOM, COLUMNS).width;

/** What was just added, as many posters as fit on two rows. */
export function DenseShape({ section, onHold }: Readonly<ShapeProps>) {
  const client = useClient();
  const tileOf = useHomeTile(onHold);

  return (
    <TileGrid
      title={section.title}
      entries={section.items}
      columns={COLUMNS}
      renderTile={(entry) => (
        <PosterCard
          {...tileOf(entry)}
          art={entryPoster(client, entry, POSTER_W)}
          caption="fallback"
          width={POSTER_W}
        />
      )}
    />
  );
}
