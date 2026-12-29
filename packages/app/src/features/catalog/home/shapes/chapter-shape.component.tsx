import { entryBackdrop, type HomeEntry, posterColors } from '@kromatv/core';
import { Box, Img, styles, Text, tintGradient, useTheme, Veil } from '@kromatv/ui/kit';
import type { Room } from '#app/shared/layout/section-room';
import { themeRamp } from '#app/shared/look/theme-ramp';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type RowEntry, titleTarget } from '../row-entry';
import { PosterTile } from './poster-tile.component';
import { SectionRoom } from './section-room.component';
import { ShapeHeading } from './shape-heading.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const POSTER = { narrow: 124, wide: 158 } as const;
const BACKDROP_W = 1600;

const s = styles({
  band: { minH: 560, justify: 'space-between', mt: 40, py: 40, gap: 180, overflow: 'hidden' },
  words: { gap: 14, maxW: 560 },
  name: { '@lg': { text: 'hero' } },
  reason: { maxW: 420 },
});

const chapterRamp = themeRamp((bg) => [
  `linear-gradient(180deg, ${bg('bg')} 0%, ${bg('bg/40')} 24%, ${bg('bg/10')} 50%, ${bg('bg/82')} 78%, ${bg('bg')} 100%)`,
  `linear-gradient(90deg, ${bg('bg/72')} 0%, ${bg('bg/40')} 46%, ${bg('bg/0')} 82%)`,
]);

function ChapterArt({ entry }: Readonly<{ entry: HomeEntry }>) {
  const { client, imageUrl } = useAppPlatform();
  const ramp = chapterRamp(useTheme());

  return (
    <>
      <Img
        src={client && imageUrl(entryBackdrop(client, entry, BACKDROP_W))}
        background={tintGradient(posterColors(titleTarget(entry).id))}
        position="50% 30%"
        opaque
        fill
      />
      <Veil ramp={ramp} />
    </>
  );
}

interface ChapterProps {
  title: string;
  reason: string | null;
  entries: readonly RowEntry[];
  room: Room;
}

function ChapterWords({ title, reason }: Readonly<Pick<ChapterProps, 'title' | 'reason'>>) {
  return (
    <Box style={s.words}>
      <ShapeHeading variant="h1" lines={3} style={s.name} onArt>
        {title}
      </ShapeHeading>
      {reason ? (
        <Text style={s.reason} lines={4} onArt>
          {reason}
        </Text>
      ) : null}
    </Box>
  );
}

function Chapter({ title, reason, entries, room }: Readonly<ChapterProps>) {
  const poster = room.wide ? POSTER.wide : POSTER.narrow;
  const [first] = entries;

  return (
    <Box style={[s.band, room.across.margin]}>
      {first ? <ChapterArt entry={first.entry} /> : null}
      <Box style={room.across.gutters}>
        <ChapterWords title={title} reason={reason} />
      </Box>
      <ShapeRail
        data={entries}
        tileWidth={poster}
        gap={GAP}
        edges={{ gutters: room.across.gutters }}
        renderItem={(row) => <PosterTile row={row} width={poster} />}
      />
    </Box>
  );
}

/** A theme or a collection as a chapter of its own: its name across a picture from edge to edge, its titles at the foot. */
export function ChapterShape({ title, reason, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {(room) => <Chapter title={title} reason={reason} entries={entries} room={room} />}
    </SectionRoom>
  );
}
