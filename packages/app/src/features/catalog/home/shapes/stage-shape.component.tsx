import { entryId, entryMetaLine, entryTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  CenterRail,
  ease,
  FadeThrough,
  GlideView,
  growth,
  motion,
  RING_ROOM,
  styles,
  Text,
  useDeliberateHover,
  usePrefetchAhead,
  useReducedMotion,
  useTextScale,
} from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { ListToggle, PlayButton } from '../billboard-actions.component';
import { ListIcon } from '../list-icon.component';
import type { RowEntry } from '../row-entry';
import { TitleName } from '../title-name.component';
import { TileArt, TitleTile } from '../title-tile.component';
import { useTitleLogo } from '../use-title-logo.hook';
import type { Room } from '#app/shared/layout/section-room';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 4;
const POSTER_SHARE = 0.6;
const POSTER_MAX = 260;
const BESIDE = { poster: 216, gap: 20, pitch: 380 } as const;
const LOGO = { width: 340, height: 104 } as const;
const LOGOS_AHEAD = 6;
const LONGEST_WORDS = { noted: 104, bare: 78 } as const;
const WINGS = { opacity: 0.45, scale: 0.9 } as const;

const s = styles({
  one: { py: RING_ROOM },
  poster: { w: '100%', aspect: 2 / 3, radius: 'mobileLarge' },
  words: { mt: RING_ROOM + 4 },
  copy: { align: 'center', gap: 4, px: 24 },
  actions: { row: true, justify: 'center', align: 'center', gap: 12, mt: 8 },
  beside: { row: true, align: 'center', gap: 48 },
  pitch: { w: BESIDE.pitch, gap: 14 },
  said: { gap: 14 },
  name: { minH: LOGO.height, justify: 'flex-end' },
  why: { minH: 64 },
  rail: { flex: true },
  start: { justify: 'flex-start', mt: 10 },
});

interface StagePosterProps {
  row: RowEntry;
  width: number;
}

function StagePoster({ row, width }: Readonly<StagePosterProps>) {
  const spoken = [entryTitle(row.entry), row.note].filter(Boolean).join(', ');

  return (
    <TitleTile row={row} label={spoken}>
      {(hovered) => (
        <TileArt row={row} art="poster" width={width} hovered={hovered} style={s.poster} />
      )}
    </TitleTile>
  );
}

function BesidePoster({ up, ...poster }: Readonly<StagePosterProps & { up: boolean }>) {
  const still = useReducedMotion();

  return (
    <GlideView
      opacity={up ? 1 : WINGS.opacity}
      scale={up ? 1 : WINGS.scale}
      ms={motion.duration.base}
      easing={ease.out}
      still={still}
    >
      <StagePoster {...poster} />
    </GlideView>
  );
}

function StageActions({ row, style }: Readonly<{ row: RowEntry; style?: StyleProp<ViewStyle> }>) {
  const t = useT();
  const { entry } = row;

  return (
    <Box style={[s.actions, style]}>
      <PlayButton entry={entry} label={t('player.play')} variant="glass" />
      <ListToggle id={entryId(entry)} Face={ListIcon} />
    </Box>
  );
}

function StageCopy({ row }: Readonly<{ row: RowEntry }>) {
  const t = useT();
  const { entry, note } = row;

  return (
    <Box style={s.copy}>
      <Text variant="h2" textAlign="center" lines={2}>
        {entryTitle(entry)}
      </Text>
      <Text variant="meta" color="textMuted" textAlign="center" lines={1}>
        {entryMetaLine(t, entry)}
      </Text>
      {note ? (
        <Text variant="label" textAlign="center" lines={2} mt={4}>
          {note}
        </Text>
      ) : null}
    </Box>
  );
}

const isNoted = (entries: readonly RowEntry[]) => entries.some(({ note }) => Boolean(note));

const eachOf =
  (entries: readonly RowEntry[], renderRow: (row: RowEntry) => ReactNode) => (index: number) => {
    const row = entries[index];
    return row ? renderRow(row) : null;
  };

function Stage({ entries, room }: Readonly<{ entries: readonly RowEntry[]; room: Room }>) {
  const [page, setPage] = useState(0);
  const tall = LONGEST_WORDS[isNoted(entries) ? 'noted' : 'bare'] * useTextScale(growth.body);
  const poster = Math.min(POSTER_MAX, Math.round(room.width * POSTER_SHARE));
  const at = Math.min(page, entries.length - 1);
  const row = entries[at];

  return (
    <CenterRail.Root
      count={entries.length}
      page={at}
      onPageChange={setPage}
      width={poster}
      gap={GAP}
      style={[s.one, room.across.margin]}
    >
      <CenterRail.Items>
        {eachOf(entries, (one) => (
          <StagePoster row={one} width={poster} />
        ))}
      </CenterRail.Items>
      <CenterRail.Words style={[s.words, { minHeight: tall }]}>
        {eachOf(entries, (one) => (
          <StageCopy row={one} />
        ))}
      </CenterRail.Words>
      {row ? <StageActions row={row} /> : null}
    </CenterRail.Root>
  );
}

function StagePitch({ row, noted }: Readonly<{ row: RowEntry; noted: boolean }>) {
  const t = useT();
  const { entry, note } = row;

  return (
    <>
      <Box style={s.name}>
        <TitleName entry={entry} variant="h1" {...LOGO} />
      </Box>
      <Text variant="label" color="textMuted" lines={1}>
        {entryMetaLine(t, entry)}
      </Text>
      {noted ? (
        <Box style={s.why}>
          {note ? (
            <Text variant="subheading" lines={2}>
              {note}
            </Text>
          ) : null}
        </Box>
      ) : null}
    </>
  );
}

interface EntriesAt {
  entries: readonly RowEntry[];
  at: number;
}

function BesideWords({ entries, at }: Readonly<EntriesAt>) {
  const logoOf = useTitleLogo(LOGO.width);
  usePrefetchAhead(entries.slice(at + 1, at + 1 + LOGOS_AHEAD).map(({ entry }) => logoOf(entry)));
  const row = entries[at];
  const noted = isNoted(entries);

  return (
    <Box style={s.pitch}>
      <FadeThrough value={at} style={s.said}>
        {eachOf(entries, (one) => (
          <StagePitch row={one} noted={noted} />
        ))}
      </FadeThrough>
      {row ? <StageActions row={row} style={s.start} /> : null}
    </Box>
  );
}

function StageBeside({ entries, room }: Readonly<{ entries: readonly RowEntry[]; room: Room }>) {
  const [pointed, setPointed] = useState(0);
  const at = Math.min(pointed, entries.length - 1);
  const point = useDeliberateHover(setPointed);
  const { paddingStart } = room.gutters;

  return (
    <Box style={[s.beside, { paddingStart }]}>
      <BesideWords entries={entries} at={at} />
      <Box style={s.rail}>
        <ShapeRail
          data={entries}
          tileWidth={BESIDE.poster}
          gap={BESIDE.gap}
          edges={room.beside}
          renderItem={(one, index) => (
            <Box onPointerEnter={() => point(index)} onFocus={() => setPointed(index)}>
              <BesidePoster row={one} width={BESIDE.poster} up={index === at} />
            </Box>
          )}
        />
      </Box>
    </Box>
  );
}

/** What was picked for the viewer: one poster at a time with why, the words beside the posters on a wide page. */
export function StageShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  return (
    <SectionRoom>
      {(room) => {
        const Layout = room.wide ? StageBeside : Stage;
        return (
          <>
            {renderHeading()}
            <Layout entries={entries} room={room} />
          </>
        );
      }}
    </SectionRoom>
  );
}
