import type { SectionLead } from '@kromatv/client/media';
import { entriesByYear, entryId, entryPoster, entryYear, titleRuntime } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  gutter,
  Img,
  PosterCard,
  Rail,
  RING_ROOM,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import type { SectionTitle, ShapeProps } from './shape-props';
import { PAGE_ROOM, postersAcross } from './tiles-across';

const PORTRAIT_W = 320;
const BESIDE = 32;
const POSTER = postersAcross(PAGE_ROOM - PORTRAIT_W - BESIDE, 5);
const FACTS = 52;
const HEIGHT = POSTER.height + FACTS;

type Somebody = Extract<SectionLead, { type: 'person' }>;

const s = styles({
  sides: { row: true, align: 'flex-end', mt: 34, mb: 20 },
  portrait: {
    w: PORTRAIT_W,
    h: HEIGHT,
    ms: gutter.tv,
    mb: RING_ROOM,
    radius: '2xl',
    overflow: 'hidden',
    bg: 'surface2',
    shrink: 0,
  },
  words: { absolute: true, start: 24, end: 20, bottom: 24, gap: 4 },
  years: { flex: true, minW: 0 },
  after: { pe: gutter.tv - BESIDE },
  facts: { pt: 16, px: 2 },
});

function Portrait({ person }: Readonly<{ person: Somebody }>) {
  const t = useT();
  const photo = useClient().media.artwork.resolve(person.photo, PORTRAIT_W);

  return (
    <Box style={s.portrait}>
      <Img src={photo} position="50% 15%" fill />
      <ArtScrim variant="deep" />
      <Box style={s.words}>
        <Text variant="metaTv" color="white/85" lines={1} onArt>
          {person.directs ? t('content.directedBy') : t('content.starring')}
        </Text>
        <Text variant="headingTv" color="white" lines={3} accessibilityRole="header" onArt>
          {person.name}
        </Text>
        <Text variant="metaTv" color="white/85" lines={2} onArt>
          {t('content.heldAndSeen', { held: person.held, seen: person.seen })}
        </Text>
      </Box>
    </Box>
  );
}

function YearTile({ entry, tile }: Readonly<{ entry: SectionTitle; tile: HomeTile }>) {
  const t = useT();
  const client = useClient();
  const length = entry.type === 'movie' ? titleRuntime(t, entry.item) : t('content.series');

  return (
    <>
      <PosterCard {...tile} art={entryPoster(client, entry, POSTER.width)} caption="fallback" />
      <Text variant="metaTv" color="textMuted" lines={1} style={s.facts} aria-hidden>
        {[entryYear(entry), length].filter(Boolean).join(' · ')}
      </Text>
    </>
  );
}

/** Somebody whose films the viewer watches: who they are, and their titles here, the earliest first. */
export function PersonShape({ section, onHold }: Readonly<ShapeProps>) {
  const tileOf = useHomeTile(onHold);
  const person = section.lead?.type === 'person' ? section.lead : null;
  const years = entriesByYear(section.items.map((entry) => ({ entry })));

  return (
    <Box style={s.sides}>
      {person ? <Portrait person={person} /> : null}
      <Box style={[s.years, person ? s.after : null]}>
        <Rail.Root inset={person ? BESIDE : gutter.tv}>
          {person ? null : <Rail.Title variant="subheadingTv">{section.title}</Rail.Title>}
          <Rail.List pitch={POSTER.pitch} height={HEIGHT}>
            {years.map(({ entry }) => (
              <YearTile key={entryId(entry)} entry={entry} tile={tileOf(entry)} />
            ))}
          </Rail.List>
        </Rail.Root>
      </Box>
    </Box>
  );
}
