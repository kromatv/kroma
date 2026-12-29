import { entryId, entryTitle, wholeGroupsOf } from '@kromatv/core';
import { ArtScrim, Box, styles, Text } from '@kromatv/ui/kit';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { rowsFilled } from './rows-filled';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const ROWS = 2;
const NEXT_IN_VIEW = 32;
const FEWEST = 2;
const COMFORTABLE = 300;

const s = styles({
  column: { gap: GAP, w: '100%' },
  art: { w: '100%', aspect: 4 / 3, radius: 'xl', '@lg': { aspect: 16 / 9 } },
  words: { absolute: true, start: 14, end: 12, bottom: 12, gap: 2 },
});

function tilesIn(room: number) {
  const across = Math.max(FEWEST, Math.floor(room / COMFORTABLE));
  return { across, width: Math.floor((room - NEXT_IN_VIEW - GAP * across) / across) };
}

function Picture({ row, width }: Readonly<{ row: RowEntry; width: number }>) {
  const title = entryTitle(row.entry);

  return (
    <TitleTile row={row} label={[title, row.note].filter(Boolean).join(', ')}>
      {(hovered) => (
        <TileArt row={row} art="backdrop" width={width} hovered={hovered} style={s.art}>
          <ArtScrim variant="deep" />
          <Box style={s.words}>
            <Text variant="cardTitle" color="white" lines={3} onArt>
              {title}
            </Text>
            {row.note ? (
              <Text variant="meta" color="white/85" lines={1} onArt>
                {row.note}
              </Text>
            ) : null}
          </Box>
        </TileArt>
      )}
    </TitleTile>
  );
}

/** A genre as a wall of its titles' pictures, all of one size, on two rows when they fill both. */
export function GenreShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {({ width: room, across: edges }) => {
        const { across, width } = tilesIn(room);
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={wholeGroupsOf(entries, rowsFilled(entries.length, across, ROWS))}
              tileWidth={width}
              gap={GAP}
              edges={edges}
              renderItem={(rows) => (
                <Box style={s.column}>
                  {rows.map((row) => (
                    <Picture key={entryId(row.entry)} row={row} width={width} />
                  ))}
                </Box>
              )}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
