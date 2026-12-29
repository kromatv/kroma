import { entryId, groupsOf } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import { PosterTile } from './poster-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 9;
const ROWS = 2;
const POSTER = { narrow: 92, wide: 112 } as const;

const s = styles({ column: { gap: GAP, w: '100%' } });

/** What was just added, as many posters as fit on two rows. */
export function DenseShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {({ wide, across }) => {
        const poster = wide ? POSTER.wide : POSTER.narrow;
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={groupsOf(entries, ROWS)}
              tileWidth={poster}
              gap={GAP}
              edges={across}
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
