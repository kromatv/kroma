import { entryId, entryMetaLine, entryTitle } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  ease,
  GlideView,
  motion,
  styles,
  Text,
  useDeliberateHover,
  usePrefetchAhead,
  useReducedMotion,
} from '@kromatv/ui/kit';
import { useState } from 'react';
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
const WINGS = { opacity: 0.45, scale: 0.9 } as const;

const s = styles({
  poster: { w: '100%', aspect: 2 / 3, radius: 'mobileLarge' },
  copy: { align: 'center', gap: 4, px: 24, mt: 4 },
  actions: { row: true, justify: 'center', align: 'center', gap: 12, mt: 16 },
  beside: { row: true, align: 'center', gap: 48 },
  pitch: { w: BESIDE.pitch, gap: 14 },
  name: { minH: LOGO.height, justify: 'flex-end' },
  why: { minH: 64 },
  rail: { flex: true },
  start: { justify: 'flex-start', mt: 10 },
});

function StagePoster({ row, width, up }: Readonly<{ row: RowEntry; width: number; up: boolean }>) {
  const still = useReducedMotion();
  const spoken = [entryTitle(row.entry), row.note].filter(Boolean).join(', ');

  return (
    <GlideView
      opacity={up ? 1 : WINGS.opacity}
      scale={up ? 1 : WINGS.scale}
      ms={motion.duration.base}
      easing={ease.out}
      still={still}
    >
      <TitleTile row={row} label={spoken}>
        {(hovered) => (
          <TileArt row={row} art="poster" width={width} hovered={hovered} style={s.poster} />
        )}
      </TitleTile>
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
      <StageActions row={row} />
    </Box>
  );
}

function StagePitch({ row }: Readonly<{ row: RowEntry }>) {
  const t = useT();
  const { entry, note } = row;

  return (
    <Box style={s.pitch}>
      <Box style={s.name}>
        <TitleName entry={entry} variant="h1" {...LOGO} />
      </Box>
      <Text variant="label" color="textMuted" lines={1}>
        {entryMetaLine(t, entry)}
      </Text>
      <Box style={s.why}>
        {note ? (
          <Text variant="subheading" lines={2}>
            {note}
          </Text>
        ) : null}
      </Box>
      <StageActions row={row} style={s.start} />
    </Box>
  );
}

const centred = ({ width, across: { gutters } }: Room, poster: number) => {
  const beside = (width - poster) / 2;
  return {
    paddingStart: gutters.paddingStart + beside,
    paddingEnd: gutters.paddingEnd + beside,
  };
};

function Stage({ entries, room }: Readonly<{ entries: readonly RowEntry[]; room: Room }>) {
  const [at, setAt] = useState(0);
  const poster = Math.min(POSTER_MAX, Math.round(room.width * POSTER_SHARE));
  const row = entries[at] ?? entries[0];

  return (
    <Box style={room.across.margin}>
      <ShapeRail
        data={entries}
        tileWidth={poster}
        gap={GAP}
        edges={{ gutters: centred(room, poster) }}
        onIndexChange={setAt}
        oneByOne
        renderItem={(one, index) => <StagePoster row={one} width={poster} up={index === at} />}
      />
      {row ? <StageCopy row={row} /> : null}
    </Box>
  );
}

function StageBeside({ entries, room }: Readonly<{ entries: readonly RowEntry[]; room: Room }>) {
  const [at, setAt] = useState(0);
  const point = useDeliberateHover(setAt);
  const logoOf = useTitleLogo(LOGO.width);
  usePrefetchAhead(entries.slice(at + 1, at + 1 + LOGOS_AHEAD).map(({ entry }) => logoOf(entry)));
  const row = entries[at] ?? entries[0];
  const { paddingStart } = room.gutters;

  return (
    <Box style={[s.beside, { paddingStart }]}>
      {row ? <StagePitch row={row} /> : null}
      <Box style={s.rail}>
        <ShapeRail
          data={entries}
          tileWidth={BESIDE.poster}
          gap={BESIDE.gap}
          edges={room.beside}
          renderItem={(one, index) => (
            <Box onPointerEnter={() => point(index)} onFocus={() => setAt(index)}>
              <StagePoster row={one} width={BESIDE.poster} up={index === at} />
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
