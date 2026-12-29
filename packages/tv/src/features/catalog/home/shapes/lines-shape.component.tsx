import {
  entryBackdrop,
  entryId,
  entryLine,
  entryScore,
  entryYear,
  type HomeEntry,
} from '@kromatv/core';
import { Box, Rail, shade, styles, Text, Veil } from '@kromatv/ui/kit';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { ArtTile } from './art-tile.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { PAGE_ROOM, tilesAcross } from './tiles-across';

const PITCH = tilesAcross(PAGE_ROOM, 2).pitch;
const HEIGHT = 460;
const STILL_W = 960;
const RAMP = `linear-gradient(90deg, ${shade(0.82)} 0%, ${shade(0.5)} 52%, ${shade(0.1)} 100%)`;

const s = styles({
  card: { h: HEIGHT },
  words: { fill: true, p: 40, justify: 'space-between' },
  told: { maxW: 620, gap: 10 },
});

const marks = (entry: HomeEntry) =>
  [entryScore(entry), entryYear(entry)].filter(Boolean).join(' · ');

function LineCard({ entry, tile }: Readonly<{ entry: SectionTitle; tile: HomeTile }>) {
  const client = useClient();
  const line = entryLine(entry);

  return (
    <ArtTile
      tile={tile}
      label={`${tile.title}. ${line}`}
      src={entryBackdrop(client, entry, STILL_W)}
      style={s.card}
    >
      <Veil ramp={RAMP} />
      <Box style={s.words}>
        <Box style={s.told}>
          <Text variant="titleTv" color="white" lines={3} onArt>
            {tile.title}
          </Text>
          <Text variant="bodyTv" color="white" lines={3} onArt>
            {line}
          </Text>
        </Box>
        <Text variant="labelTv" color="white" lines={1} onArt>
          {marks(entry)}
        </Text>
      </Box>
    </ArtTile>
  );
}

/** The best rated titles, each telling itself: its name in large type and its own line under it. */
export function LinesShape({ section, onHold }: Readonly<ShapeProps>) {
  const tileOf = useHomeTile(onHold);

  return (
    <HomeRow title={section.title} reason={section.reason}>
      <Rail.List pitch={PITCH} height={HEIGHT}>
        {section.items.map((entry) => (
          <LineCard key={entryId(entry)} entry={entry} tile={tileOf(entry)} />
        ))}
      </Rail.List>
    </HomeRow>
  );
}
