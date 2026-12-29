import { entryLine, entryScore, entryTitle, entryYear, type HomeEntry } from '@kromatv/core';
import { Box, shade, styles, Text, Veil } from '@kromatv/ui/kit';
import { PlayRound } from '../play-round.component';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 14;
const NEXT_IN_VIEW = 32;
const WIDEST = 640;

const LINE_RAMP = `linear-gradient(180deg, ${shade(0.8)} 0%, ${shade(0.46)} 46%, ${shade(0.12)} 66%, ${shade(0.82)} 100%)`;

const s = styles({
  art: { w: '100%', h: 380, radius: 'row', '@lg': { h: 360 } },
  words: {
    absolute: true,
    top: 20,
    start: 20,
    end: 20,
    gap: 6,
    '@lg': { top: 28, start: 28, maxW: 440 },
  },
  foot: { absolute: true, start: 20, end: 84, bottom: 24, '@lg': { start: 28 } },
  play: { absolute: true, end: 18, bottom: 18 },
});

const marks = (entry: HomeEntry) =>
  [entryScore(entry), entryYear(entry)].filter(Boolean).join(' · ');

function Words({ entry }: Readonly<{ entry: HomeEntry }>) {
  return (
    <Box style={s.words}>
      <Text variant="h1" color="white" lines={3} onArt>
        {entryTitle(entry)}
      </Text>
      <Text variant="body" color="white" lines={4} onArt>
        {entryLine(entry)}
      </Text>
    </Box>
  );
}

function LineCard({ row, width }: Readonly<{ row: RowEntry; width: number }>) {
  const { entry } = row;

  return (
    <Box w="100%">
      <TitleTile row={row} label={`${entryTitle(entry)}. ${entryLine(entry)}`}>
        {(hovered) => (
          <TileArt row={row} art="backdrop" width={width} hovered={hovered} style={s.art}>
            <Veil ramp={LINE_RAMP} />
            <Words entry={entry} />
            <Box style={s.foot}>
              <Text variant="label" color="white" lines={1} onArt>
                {marks(entry)}
              </Text>
            </Box>
          </TileArt>
        )}
      </TitleTile>
      <Box style={s.play}>
        <PlayRound entry={entry} />
      </Box>
    </Box>
  );
}

/** The best rated titles, each telling itself: its name in large type and its own line under it. */
export function LinesShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {({ width, across }) => {
        const card = Math.min(WIDEST, width - NEXT_IN_VIEW);
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={entries}
              tileWidth={card}
              gap={GAP}
              edges={across}
              renderItem={(row) => <LineCard row={row} width={card} />}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
