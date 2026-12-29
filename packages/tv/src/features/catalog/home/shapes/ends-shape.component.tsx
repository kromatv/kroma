import { entryBackdrop, entryId, entryLengthMs, sentenceCase } from '@kromatv/core';
import { useEndsAt, useLocale, useT } from '@kromatv/ui';
import { Box, Rail, shade, styles, Text, Veil } from '@kromatv/ui/kit';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { ArtTile } from './art-tile.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { PAGE_ROOM, tilesAcross } from './tiles-across';

const PITCH = tilesAcross(PAGE_ROOM, 4).pitch;
const HEIGHT = 260;
const STILL_W = 640;
const RAMP = `linear-gradient(90deg, ${shade(0.88)} 0%, ${shade(0.74)} 46%, ${shade(0.48)} 100%)`;

const s = styles({
  tile: { h: HEIGHT },
  words: { fill: true, px: 26, py: 22, gap: 6, justify: 'flex-end' },
});

function EndsTile({ entry, tile }: Readonly<{ entry: SectionTitle; tile: HomeTile }>) {
  const t = useT();
  const client = useClient();
  const locale = useLocale();
  const ends = t('content.endsAtShort', { time: useEndsAt(entryLengthMs(entry)) });

  return (
    <ArtTile
      tile={tile}
      label={`${tile.title}, ${ends}`}
      src={entryBackdrop(client, entry, STILL_W)}
      style={s.tile}
    >
      <Veil ramp={RAMP} />
      <Box style={s.words}>
        <Text variant="subheadingTv" lines={3}>
          {tile.title}
        </Text>
        <Text variant="labelTv" lines={1}>
          {sentenceCase(ends, locale)}
        </Text>
      </Box>
    </ArtTile>
  );
}

/** Films that end tonight: each with the time it would, were it started now. */
export function EndsShape({ section, onHold }: Readonly<ShapeProps>) {
  const t = useT();
  const tileOf = useHomeTile(onHold);

  return (
    <HomeRow title={section.title} reason={t('content.endsIfNow')}>
      <Rail.List pitch={PITCH} height={HEIGHT}>
        {section.items
          .filter((entry) => entryLengthMs(entry) > 0)
          .map((entry) => (
            <EndsTile key={entryId(entry)} entry={entry} tile={tileOf(entry)} />
          ))}
      </Rail.List>
    </HomeRow>
  );
}
