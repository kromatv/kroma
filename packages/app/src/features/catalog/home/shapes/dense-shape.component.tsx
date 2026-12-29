import { entryId, groupsOf } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import { PosterTile } from './poster-tile.component';
import { rowsFilled } from './rows-filled';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 9;
const ROWS = 2;
const POSTER = { narrow: 92, wide: 112 } as const;

const s = styles({ column: { gap: GAP, w: '100%' } });

/** What was just added, as small posters on two rows when they fill both. */
export function DenseShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {({ width, wide, across: edges }) => {
        const poster = wide ? POSTER.wide : POSTER.narrow;
        const across = Math.floor((width + GAP) / (poster + GAP));
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={groupsOf(entries, rowsFilled(entries.length, across, ROWS))}
              tileWidth={poster}
              gap={GAP}
              edges={edges}
              renderItem={(rows) => (
                <Box style={s.column}>
                  {rows.map((row) => (
                    <PosterTile key={entryId(row.entry)} row={row} width={poster} />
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
