import { entryBackdrop, entryId } from '@kromatv/core';
import { ArtScrim, Box, styles, Text } from '@kromatv/ui/kit';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { ArtTile } from './art-tile.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { TileGrid } from './tile-grid.component';
import { PAGE_ROOM, tilesAcross } from './tiles-across';

const COLUMNS = 4;
const { width: WIDTH } = tilesAcross(PAGE_ROOM, COLUMNS);

const s = styles({
  tile: { w: WIDTH },
  picture: { h: Math.round((WIDTH * 9) / 16) },
  words: { absolute: true, start: 22, end: 22, bottom: 18, gap: 4 },
});

interface PictureProps {
  entry: SectionTitle;
  note: string | undefined;
  tile: HomeTile;
}

function Picture({ entry, note, tile }: Readonly<PictureProps>) {
  const client = useClient();

  return (
    <Box style={s.tile}>
      <ArtTile
        tile={tile}
        label={[tile.title, note].filter(Boolean).join(', ')}
        src={entryBackdrop(client, entry, WIDTH)}
        style={s.picture}
      >
        <ArtScrim variant="deep" />
        <Box style={s.words}>
          <Text variant="labelTv" color="white" lines={2} onArt>
            {tile.title}
          </Text>
          {note ? (
            <Text variant="metaTv" color="white/85" lines={1} onArt>
              {note}
            </Text>
          ) : null}
        </Box>
      </ArtTile>
    </Box>
  );
}

/** A genre as a wall of its titles' pictures, all of one size. */
export function MosaicShape({ section, onHold }: Readonly<ShapeProps>) {
  const { title, reason, items, notes } = section;
  const tileOf = useHomeTile(onHold);

  return (
    <TileGrid
      title={title}
      reason={reason}
      entries={items}
      columns={COLUMNS}
      renderTile={(entry) => (
        <Picture entry={entry} note={notes[entryId(entry)]} tile={tileOf(entry)} />
      )}
    />
  );
}
