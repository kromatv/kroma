import type { CrewMember } from '@kromatv/client/media';
import {
  alsoDirected,
  entryId,
  entryTitle,
  entryYear,
  type HomeEntry,
  titleRuntime,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, styles, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import type { Room } from '#app/shared/layout/section-room';
import { useSignedInClient } from '#app/shared/platform/app-platform';
import type { RowEntry } from '../home/row-entry';
import { PosterTile } from '../home/shapes/poster-tile.component';
import { SectionRoom } from '../home/shapes/section-room.component';
import { ShapeHeading } from '../home/shapes/shape-heading.component';
import { ShapeRail } from '../home/shapes/shape-rail.component';
import { PictureFrame, TileArt, TitleTile } from '../home/title-tile.component';
import { PersonTile, useFace } from './person-tile.component';

const HOUR_MS = 3_600_000;
const LINES = 3;
const GAP = 14;
const POSTER = 148;
const FACE = { narrow: 64, wide: 104 } as const;

const s = styles({
  above: { gap: 18, mt: 40 },
  head: { row: true, align: 'center', gap: 16 },
  face: { w: '100%', aspect: 1, radius: 'circle' },
  words: { flex: true, minW: 0, gap: 4 },
  beside: { row: true, align: 'center', gap: 28, mt: 56 },
  intro: { row: true, align: 'center', gap: 20, w: 360, shrink: 0 },
  rail: { flex: true, minW: 0 },
  line: {
    row: true,
    align: 'center',
    gap: GAP,
    py: 10,
    borderTopWidth: 1,
    borderTopColor: 'border',
  },
  poster: { w: 48, aspect: 2 / 3, radius: 'sm' },
  names: { flex: true, minW: 0, gap: 2 },
});

const rowsOf = (entries: readonly HomeEntry[]) =>
  entries.map((entry, at): RowEntry => ({ entry, rank: at + 1, note: null }));

const lineOf = (t: Translate, entry: HomeEntry) =>
  [entryYear(entry), entry.type === 'movie' ? titleRuntime(t, entry.item) : t('content.series')]
    .filter(Boolean)
    .join(' · ');

function Intro({ director, width }: Readonly<{ director: CrewMember; width: number }>) {
  const t = useT();
  const src = useFace()(director, width);

  return (
    <>
      <PersonTile person={director} style={{ width }}>
        {(hovered) => (
          <PictureFrame
            src={src}
            tint={director.name}
            position="50% 20%"
            hovered={hovered}
            style={s.face}
          />
        )}
      </PersonTile>
      <Box style={s.words}>
        <Text variant="label" color="textMuted">
          {t('content.alsoDirectedBy')}
        </Text>
        <ShapeHeading variant="heading" lines={3}>
          {director.name}
        </ShapeHeading>
      </Box>
    </>
  );
}

function Line({ row }: Readonly<{ row: RowEntry }>) {
  const t = useT();
  const { entry } = row;

  return (
    <TitleTile row={row} lift="page">
      {(hovered) => (
        <Box style={s.line}>
          <TileArt row={row} art="poster" width={48} hovered={hovered} style={s.poster} />
          <Box style={s.names}>
            <Text variant="label" lines={1}>
              {entryTitle(entry)}
            </Text>
            <Text variant="meta" color="textMuted" lines={1}>
              {lineOf(t, entry)}
            </Text>
          </Box>
        </Box>
      )}
    </TitleTile>
  );
}

interface HandProps {
  director: CrewMember;
  rows: readonly RowEntry[];
  room: Room;
}

function Above({ director, rows, room: { gutters } }: Readonly<HandProps>) {
  return (
    <Box style={[s.above, gutters]}>
      <Box style={s.head}>
        <Intro director={director} width={FACE.narrow} />
      </Box>
      <Box>
        {rows.slice(0, LINES).map((row) => (
          <Line key={entryId(row.entry)} row={row} />
        ))}
      </Box>
    </Box>
  );
}

function Beside({ director, rows, room: { gutters, beside } }: Readonly<HandProps>) {
  const { paddingStart } = gutters;

  return (
    <Box style={[s.beside, { paddingStart }]}>
      <Box style={s.intro}>
        <Intro director={director} width={FACE.wide} />
      </Box>
      <Box style={s.rail}>
        <ShapeRail
          data={rows}
          tileWidth={POSTER}
          gap={GAP}
          edges={beside}
          renderItem={(row) => <PosterTile row={row} width={POSTER} />}
        />
      </Box>
    </Box>
  );
}

interface SameHandProps {
  director: CrewMember;
  /** The title whose page this is, left out of its director's others. */
  except: string;
}

/** What else on the server the director of a film made, under their face and name. Nothing until the
 *  server names one. */
export function SameHand({ director, except }: Readonly<SameHandProps>) {
  const client = useSignedInClient();
  const { data } = useQuery({ ...client.query.media.people(director.name), staleTime: HOUR_MS });
  const rows = rowsOf(alsoDirected(data?.results ?? [], director, except));
  if (rows.length === 0) {
    return null;
  }
  return (
    <SectionRoom>
      {(room) => {
        const Layout = room.wide ? Beside : Above;
        return <Layout director={director} rows={rows} room={room} />;
      }}
    </SectionRoom>
  );
}
