import type { SectionLead } from '@kromatv/client/media';
import { entriesByYear, entryTitle, entryYear, titleRuntime } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Img, RING_ROOM, styles, Text } from '@kromatv/ui/kit';
import type { StyleProp, ViewStyle } from 'react-native';
import type { Room, RowEdges } from '#app/shared/layout/section-room';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import type { RowEntry } from '../row-entry';
import { PosterTile } from './poster-tile.component';
import { SectionRoom } from './section-room.component';
import { ShapeHeading } from './shape-heading.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 14;
const DOT = 11;
const POSTER = { narrow: 108, wide: 156 } as const;
const PORTRAIT = 240;

type Somebody = Extract<SectionLead, { type: 'person' }>;

const s = styles({
  above: { row: true, align: 'flex-end', justify: 'space-between', gap: 16, mt: 40, mb: 20 },
  aboveFace: { w: 112, aspect: 4 / 5, radius: 'mobileLarge', overflow: 'hidden', shrink: 0 },
  aboveWords: { flex: true, minW: 0 },
  beside: { row: true, align: 'flex-end', gap: 40, mt: 40 },
  portrait: { w: PORTRAIT, gap: 16, pb: RING_ROOM },
  portraitFace: { w: '100%', h: 188, radius: 'xl', overflow: 'hidden' },
  words: { gap: 4 },
  years: { flex: true },
  year: { row: true, align: 'center', gap: 8, mt: 8, mb: 14 },
  dot: { w: DOT, h: DOT, radius: 'pill', border: 'textMuted', borderWidth: 2 },
  line: { grow: 1, h: 2, bg: 'border', me: -GAP },
});

function Face({ person, style }: Readonly<{ person: Somebody; style: StyleProp<ViewStyle> }>) {
  const { client } = useAppPlatform();
  const photo = client?.media.artwork.resolve(person.photo, PORTRAIT * 2) ?? null;

  return photo ? <Img src={photo} position="50% 15%" style={style} /> : null;
}

function Words({ person }: Readonly<{ person: Somebody }>) {
  const t = useT();

  return (
    <Box style={s.words}>
      <Text variant="label" color="textMuted">
        {person.directs ? t('content.directedBy') : t('content.starring')}
      </Text>
      <ShapeHeading variant="h1" lines={3}>
        {person.name}
      </ShapeHeading>
      <Text variant="label" color="textMuted" mt={4}>
        {t('content.heldAndSeen', { held: person.held, seen: person.seen })}
      </Text>
    </Box>
  );
}

function YearTile({ row, width }: Readonly<{ row: RowEntry; width: number }>) {
  const t = useT();
  const { entry } = row;
  const year = entryYear(entry);
  const length = entry.type === 'movie' ? titleRuntime(t, entry.item) : t('content.series');
  const spoken = [entryTitle(entry), year].filter(Boolean).join(', ');

  return (
    <Box w="100%">
      <Text variant="cardTitle" tabular aria-hidden>
        {year ?? '\u00a0'}
      </Text>
      <Box style={s.year} aria-hidden>
        <Box style={s.dot} />
        <Box style={s.line} />
      </Box>
      <PosterTile row={row} width={width} label={spoken} />
      <Text variant="meta" color="textMuted" lines={1} mt={8}>
        {length}
      </Text>
    </Box>
  );
}

interface YearsProps {
  entries: readonly RowEntry[];
  poster: number;
  edges: RowEdges;
}

function Years({ entries, poster, edges }: Readonly<YearsProps>) {
  return (
    <ShapeRail
      data={entriesByYear(entries)}
      tileWidth={poster}
      gap={GAP}
      edges={edges}
      renderItem={(row) => <YearTile row={row} width={poster} />}
    />
  );
}

interface CareerProps {
  person: Somebody;
  entries: readonly RowEntry[];
  room: Room;
}

function Above({ person, entries, room: { gutters, across } }: Readonly<CareerProps>) {
  return (
    <>
      <Box style={[s.above, gutters]}>
        <Box style={s.aboveWords}>
          <Words person={person} />
        </Box>
        <Face person={person} style={s.aboveFace} />
      </Box>
      <Years entries={entries} poster={POSTER.narrow} edges={across} />
    </>
  );
}

function Beside({ person, entries, room: { gutters, beside } }: Readonly<CareerProps>) {
  const { paddingStart } = gutters;

  return (
    <Box style={[s.beside, { paddingStart }]}>
      <Box style={s.portrait}>
        <Face person={person} style={s.portraitFace} />
        <Words person={person} />
      </Box>
      <Box style={s.years}>
        <Years entries={entries} poster={POSTER.wide} edges={beside} />
      </Box>
    </Box>
  );
}

/** Somebody the viewer keeps coming back to: their face and name, then their titles along the years. */
export function PersonShape({ lead, renderHeading, entries }: Readonly<ShapeProps>) {
  const person = lead?.type === 'person' ? lead : null;

  return (
    <SectionRoom>
      {(room) => {
        if (!person) {
          return (
            <>
              {renderHeading()}
              <Years entries={entries} poster={POSTER.narrow} edges={room.across} />
            </>
          );
        }
        const Career = room.wide ? Beside : Above;
        return <Career person={person} entries={entries} room={room} />;
      }}
    </SectionRoom>
  );
}
