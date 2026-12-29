import type { ContinueItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { continueLabel, groupsOf, leftToWatch, resumeLine, watchedFraction } from '@kromatv/core';
import { useEndsAt, useT } from '@kromatv/ui';
import {
  ArtScrim,
  Box,
  Icon,
  Progress,
  ProgressRing,
  RING_ROOM,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import type { Room, RowEdges } from '#app/shared/layout/section-room';
import { PictureFrame } from '../title-tile.component';
import { ResumeTile, useResumeArt } from './resume-tile.component';
import { SectionRoom } from './section-room.component';
import { ShapeRail } from './shape-rail.component';

const GAP = 14;
const RING = 44;
const BESIDE = 32;
const STILL_W = 128;
const PEEK = 28;
const NARROW = { rows: 2, height: 72 } as const;
const WIDE = { rows: 3, lead: 0.48, most: 600, column: 420 } as const;
const PICTURE = 16 / 9;

const s = styles({
  stack: { gap: 4 },
  beside: { row: true, gap: BESIDE },
  inset: { py: RING_ROOM },
  aside: { flex: true },
  lead: { w: '100%', aspect: PICTURE, radius: 'xl' },
  words: { absolute: true, start: 18, end: 18, bottom: 18, gap: 14 },
  names: { row: true, align: 'flex-end', gap: 12 },
  grow: { flex: true, gap: 2 },
  play: { center: true, w: 48, h: 48, radius: 'pill', bg: 'white' },
  column: { gap: GAP, w: '100%' },
  line: { row: true, align: 'center', gap: GAP },
  still: { h: '100%', aspect: PICTURE, radius: 'lg' },
  ring: { center: true, w: RING, h: RING },
  glyph: { fill: true, center: true },
});

const wordsOf = (t: Translate, entry: ContinueItem) => ({
  title: continueLabel(entry.item).title,
  line: resumeLine(t, entry),
});

function LeadWords({ entry }: Readonly<{ entry: ContinueItem }>) {
  const t = useT();
  const { title, line } = wordsOf(t, entry);
  const time = useEndsAt(leftToWatch(entry));

  return (
    <Box style={s.words}>
      <Box style={s.names}>
        <Box style={s.grow}>
          <Text variant="h2" color="white" lines={2} onArt>
            {title}
          </Text>
          <Text variant="meta" color="white/85" lines={1} onArt>
            {`${line}, ${t('content.endsAtShort', { time })}`}
          </Text>
        </Box>
        <Box style={s.play}>
          <Icon name="player-play-filled" size={20} color="black" />
        </Box>
      </Box>
      <Progress value={watchedFraction(entry)} thickness={4} label={title} />
    </Box>
  );
}

function Lead({ entry, width }: Readonly<{ entry: ContinueItem; width: number }>) {
  const t = useT();
  const { title, line } = wordsOf(t, entry);
  const src = useResumeArt(entry, Math.round(width));

  return (
    <ResumeTile
      entry={entry}
      label={[t('player.resume'), title, line].filter(Boolean).join(', ')}
      style={{ width }}
    >
      {(hovered) => (
        <PictureFrame src={src} tint={entry.item.id} hovered={hovered} style={s.lead}>
          <ArtScrim variant="deep" />
          <LeadWords entry={entry} />
        </PictureFrame>
      )}
    </ResumeTile>
  );
}

function FillingRing({ value }: Readonly<{ value: number }>) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(value));
    return () => cancelAnimationFrame(id);
  }, [value]);

  return (
    <Box style={s.ring} aria-hidden>
      <ProgressRing value={shown} size={RING} thickness={3} fill="accent" />
      <Box style={s.glyph}>
        <Icon name="player-play-filled" size={16} />
      </Box>
    </Box>
  );
}

function Line({ entry, height }: Readonly<{ entry: ContinueItem; height: number }>) {
  const t = useT();
  const { title, line } = wordsOf(t, entry);
  const src = useResumeArt(entry, STILL_W * 2);

  return (
    <ResumeTile entry={entry} label={[title, line].filter(Boolean).join(', ')} lift="page">
      {(hovered) => (
        <Box style={s.line} h={height}>
          <PictureFrame src={src} tint={entry.item.id} hovered={hovered} style={s.still} />
          <Box style={s.grow}>
            <Text variant="label" lines={2}>
              {title}
            </Text>
            <Text variant="meta" color="textMuted" lines={1}>
              {line}
            </Text>
          </Box>
          <FillingRing value={watchedFraction(entry)} />
        </Box>
      )}
    </ResumeTile>
  );
}

interface LinesProps {
  entries: readonly ContinueItem[];
  /** How many stand in a column. */
  rows: number;
  /** How wide a column of them is, and how tall one of them. */
  width: number;
  height: number;
  edges: RowEdges;
}

function Lines({ entries, rows, width, height, edges }: Readonly<LinesProps>) {
  return (
    <ShapeRail
      data={groupsOf(entries, rows)}
      tileWidth={width}
      gap={GAP * 2}
      edges={edges}
      renderItem={(column) => (
        <Box style={s.column}>
          {column.map((entry) => (
            <Line key={entry.item.id} entry={entry} height={height} />
          ))}
        </Box>
      )}
    />
  );
}

interface ResumeLayoutProps {
  entries: readonly ContinueItem[];
  room: Room;
}

function Stacked({ entries: [lead, ...rest], room }: Readonly<ResumeLayoutProps>) {
  const width = rest.length > NARROW.rows ? room.width - PEEK : room.width;

  return (
    <Box style={s.stack}>
      <Box style={[s.inset, room.gutters]}>
        {lead ? <Lead entry={lead} width={room.width} /> : null}
      </Box>
      {rest.length > 0 ? (
        <Lines entries={rest} {...NARROW} width={width} edges={room.across} />
      ) : null}
    </Box>
  );
}

function SideBySide({ entries: [lead, ...rest], room }: Readonly<ResumeLayoutProps>) {
  const width = Math.round(Math.min(WIDE.most, room.width * WIDE.lead));
  const height = Math.round((width / PICTURE - GAP * (WIDE.rows - 1)) / WIDE.rows);
  const { paddingStart } = room.gutters;

  return (
    <Box style={s.beside}>
      <Box style={[s.inset, { paddingStart }]}>
        {lead ? <Lead entry={lead} width={width} /> : null}
      </Box>
      <Box style={s.aside}>
        <Lines
          entries={rest}
          rows={WIDE.rows}
          height={height}
          width={Math.min(WIDE.column, room.width - width - BESIDE)}
          edges={room.beside}
        />
      </Box>
    </Box>
  );
}

/** What the viewer left part way: the last one large, with the time it would end, the others in rows
 *  whose rings say how far they are. */
export function ResumeShape({ entries }: Readonly<{ entries: readonly ContinueItem[] }>) {
  return (
    <SectionRoom>
      {(room) => {
        const Layout = room.wide ? SideBySide : Stacked;
        return <Layout entries={entries} room={room} />;
      }}
    </SectionRoom>
  );
}
