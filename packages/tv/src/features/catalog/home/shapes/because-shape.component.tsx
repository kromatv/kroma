import type { SectionLead } from '@kromatv/client/media';
import { entryId, entryPoster } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  FocusRegion,
  gutter,
  PosterCard,
  Rail,
  RING_ROOM,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { ArtTile } from './art-tile.component';
import { Band } from './band.component';
import type { ShapeProps } from './shape-props';
import { PAGE_ROOM, postersAcross } from './tiles-across';

const SEED = { width: 268, height: 402 } as const;
const BESIDE = 32;
const POSTER = postersAcross(PAGE_ROOM - SEED.width - BESIDE, 6);

type Seed = Extract<SectionLead, { type: 'title' }>['entry'];

const s = styles({
  band: { bg: 'surface2', py: 36, mt: 28, mb: 20 },
  sides: { row: true, align: 'flex-end' },
  seed: { ps: gutter.tv, pb: RING_ROOM },
  words: { absolute: true, start: 20, end: 16, bottom: 18, gap: 2 },
  kin: { flex: true, minW: 0 },
  after: { pe: gutter.tv - BESIDE },
});

function SeedTile({ entry, tile }: Readonly<{ entry: Seed; tile: HomeTile }>) {
  const t = useT();
  const client = useClient();

  return (
    <Box style={s.seed}>
      <ArtTile
        tile={tile}
        label={`${t('content.youWatched')} ${tile.title}`}
        src={entryPoster(client, entry, SEED.width)}
        style={SEED}
      >
        <ArtScrim variant="deep" />
        <Box style={s.words}>
          <Text variant="metaTv" color="white/85" lines={1} onArt>
            {t('content.youWatched')}
          </Text>
          <Text variant="labelTv" color="white" lines={3} onArt>
            {tile.title}
          </Text>
        </Box>
      </ArtTile>
    </Box>
  );
}

/** What a title the viewer watched leads to: that title at the head of a band, what resembles it beside it. */
export function BecauseShape({ section, onHold }: Readonly<ShapeProps>) {
  const t = useT();
  const client = useClient();
  const tileOf = useHomeTile(onHold);
  const seed = section.lead?.type === 'title' ? section.lead.entry : null;

  return (
    <Band style={s.band}>
      <FocusRegion style={s.sides}>
        {seed ? <SeedTile entry={seed} tile={tileOf(seed)} /> : null}
        <Box style={[s.kin, seed ? s.after : null]}>
          <Rail.Root inset={seed ? BESIDE : gutter.tv}>
            <Rail.Title variant="headingTv">
              {seed ? t('content.youMayLike') : section.title}
            </Rail.Title>
            <Rail.List pitch={POSTER.pitch} height={POSTER.height}>
              {section.items.map((entry) => (
                <PosterCard
                  key={entryId(entry)}
                  {...tileOf(entry)}
                  art={entryPoster(client, entry, POSTER.width)}
                  caption="fallback"
                />
              ))}
            </Rail.List>
          </Rail.Root>
        </Box>
      </FocusRegion>
    </Band>
  );
}
