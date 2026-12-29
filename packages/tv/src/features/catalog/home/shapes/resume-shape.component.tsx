import type { ContinueItem } from '@kromatv/client/media';
import { groupsOf, leftToWatch, resumeLine } from '@kromatv/core';
import { useEndsAt, useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  Focusable,
  FocusColumn,
  FocusRing,
  Icon,
  Img,
  Progress,
  ProgressRing,
  styles,
  Text,
  tintGradient,
} from '@kromatv/ui/kit';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { type ResumeTile, useResumeTile } from '#tv/features/catalog/home/use-resume-tile.hook';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { ArtTile } from './art-tile.component';

const ROWS = 3;
const GAP = 18;
const LEAD = { width: 752, height: 423 } as const;
const LINE = { width: 640, height: 129 } as const;
const STILL_W = 200;
const LEAD_ART_W = 960;
const RING = 56;

const s = styles({
  words: { absolute: true, start: 30, end: 30, bottom: 28, gap: 20 },
  names: { gap: 6 },
  column: { gap: GAP },
  line: { radius: 'xl', w: LINE.width },
  face: { row: true, align: 'center', gap: 20, h: LINE.height, radius: 'xl', ps: 8, pe: 24 },
  still: { w: 200, h: 113, radius: 'lg', overflow: 'hidden' },
  grow: { flex: true, minW: 0, gap: 4 },
  ring: { center: true, w: RING, h: RING },
  glyph: { fill: true, center: true },
});

interface ResumeProps {
  entry: ContinueItem;
  tile: ResumeTile;
}

function Lead({ entry, tile }: Readonly<ResumeProps>) {
  const t = useT();
  const line = resumeLine(t, entry);
  const time = useEndsAt(leftToWatch(entry));

  return (
    <Box w={LEAD.width} me={GAP}>
      <ArtTile
        tile={tile}
        label={[t('player.resume'), tile.title, line].filter(Boolean).join(', ')}
        src={tile.art(LEAD_ART_W)}
        style={LEAD}
      >
        <ArtScrim variant="deep" />
        <Box style={s.words}>
          <Box style={s.names}>
            <Text variant="titleTv" color="white" lines={2} onArt>
              {tile.title}
            </Text>
            <Text variant="labelTv" color="white/85" lines={1} onArt>
              {`${line}, ${t('content.endsAtShort', { time })}`}
            </Text>
          </Box>
          <Progress value={tile.progress} thickness={6} label={tile.title} />
        </Box>
      </ArtTile>
    </Box>
  );
}

function PlayedRing({ value }: Readonly<{ value: number }>) {
  return (
    <Box style={s.ring} aria-hidden>
      <ProgressRing value={value} size={RING} thickness={4} fill="accent" />
      <Box style={s.glyph}>
        <Icon name="player-play-filled" size={20} />
      </Box>
    </Box>
  );
}

function Line({ entry, tile }: Readonly<ResumeProps>) {
  const t = useT();
  const line = resumeLine(t, entry);

  return (
    <Focusable
      label={[tile.title, line].filter(Boolean).join(', ')}
      onPress={tile.onPress}
      onLongPress={tile.onLongPress}
      focusScale={1.02}
      style={s.line}
    >
      <FocusRing asChild>
        <Box style={s.face}>
          <Box style={s.still}>
            <Img src={tile.art(STILL_W)} background={tintGradient(tile.tint)} fill noCrossFade />
          </Box>
          <Box style={s.grow}>
            <Text variant="labelTv" lines={2}>
              {tile.title}
            </Text>
            <Text variant="metaTv" color="textMuted" lines={1}>
              {line}
            </Text>
          </Box>
          <PlayedRing value={tile.progress} />
        </Box>
      </FocusRing>
    </Focusable>
  );
}

interface ResumeShapeProps {
  items: readonly ContinueItem[];
  onHold: (title: HeldTitle) => void;
}

/** What the viewer left part way: the last one large, with the time it would end, the others as short lines. */
export function ResumeShape({ items, onHold }: Readonly<ResumeShapeProps>) {
  const t = useT();
  const tileOf = useResumeTile(onHold);
  const [lead, ...rest] = items;

  return (
    <HomeRow title={t('content.pickUp')}>
      {lead ? <Lead entry={lead} tile={tileOf(lead)} /> : null}
      {groupsOf(rest, ROWS).map((column) => (
        <FocusColumn key={column.map(({ item }) => item.id).join(' ')} style={s.column}>
          {column.map((entry) => (
            <Line key={entry.item.id} entry={entry} tile={tileOf(entry)} />
          ))}
        </FocusColumn>
      ))}
    </HomeRow>
  );
}
