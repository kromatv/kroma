import { entryTitle, type HomeEntry } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ArtScrim, Box, styles, Text } from '@kromatv/ui/kit';
import type { Room } from '#app/shared/layout/section-room';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { PosterTile } from './poster-tile.component';
import { SectionRoom } from './section-room.component';
import { ShapeHeading } from './shape-heading.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const SIZES = {
  narrow: { seed: 128, poster: 116 },
  wide: { seed: 216, poster: 172 },
} as const;

const s = styles({
  band: { bg: 'surface2', py: 22, mt: 32, '@lg': { py: 32 } },
  sides: { row: true, align: 'stretch', gap: 16, '@lg': { gap: 32 } },
  seed: { shrink: 0 },
  over: { fill: true },
  fill: { w: '100%', h: '100%' },
  seedArt: { w: '100%', h: '100%', radius: 'lg' },
  words: { absolute: true, start: 12, end: 8, bottom: 12 },
  kin: { flex: true, minW: 0 },
});

function Seed({ entry, width }: Readonly<{ entry: HomeEntry; width: number }>) {
  const t = useT();
  const row = { entry, rank: 0, note: null };
  const title = entryTitle(entry);

  return (
    <Box style={[s.seed, { width }]}>
      <TitleTile
        row={row}
        label={`${t('content.youWatched')} ${title}`}
        style={s.over}
        hitStyle={s.fill}
      >
        {(hovered) => (
          <TileArt row={row} art="poster" width={width} hovered={hovered} style={s.seedArt}>
            <ArtScrim variant="deep" />
            <Box style={s.words}>
              <Text variant="meta" color="white/85" lines={1} onArt>
                {t('content.youWatched')}
              </Text>
              <Text variant="cardTitle" color="white" lines={3} onArt>
                {title}
              </Text>
            </Box>
          </TileArt>
        )}
      </TitleTile>
    </Box>
  );
}

interface KinProps {
  heading: string;
  entries: readonly RowEntry[];
  poster: number;
  room: Room;
}

function Kin({ heading, entries, poster, room }: Readonly<KinProps>) {
  return (
    <Box style={s.kin}>
      <ShapeHeading>{heading}</ShapeHeading>
      <ShapeRail
        data={entries}
        tileWidth={poster}
        gap={GAP}
        edges={{ gutters: room.beside.gutters }}
        renderItem={(row) => <PosterTile row={row} width={poster} />}
      />
    </Box>
  );
}

/** What a title the viewer watched leads to: that title at the head of a band, what resembles it beside it. */
export function BecauseShape({ title, lead, entries }: Readonly<ShapeProps>) {
  const t = useT();
  const seed = lead?.type === 'title' ? lead.entry : null;

  return (
    <SectionRoom>
      {(room) => {
        const size = room.wide ? SIZES.wide : SIZES.narrow;
        const { paddingStart } = room.across.gutters;
        return (
          <Box style={[s.band, room.across.margin]}>
            <Box style={[s.sides, { paddingStart }]}>
              {seed ? <Seed entry={seed} width={size.seed} /> : null}
              <Kin
                heading={seed ? t('content.youMayLike') : title}
                entries={entries}
                poster={size.poster}
                room={room}
              />
            </Box>
          </Box>
        );
      }}
    </SectionRoom>
  );
}
