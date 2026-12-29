import { groupsOf, mosaicSize } from '@kromatv/core';
import { MosaicBlock } from './mosaic-block.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const NEXT_IN_VIEW = 32;

/** A genre as mosaics of its titles' pictures, one mosaic at a time, the next in view beside it. */
export function GenreShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {({ width, wide, across }) => {
        const look = wide ? 'spread' : 'tall';
        const blocks = groupsOf(entries, mosaicSize(look));
        const spread = blocks.length > 1 ? width - NEXT_IN_VIEW : width;
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={blocks}
              tileWidth={spread}
              gap={GAP}
              edges={across}
              renderItem={(rows) => <MosaicBlock rows={rows} look={look} across={spread} />}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
