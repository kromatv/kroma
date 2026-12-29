import type { SectionArrival } from '@kromatv/client/media';
import { type ArrivalDay, arrivalDays, arrivalNote, entryTitle } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { ArtScrim, Box, styles, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const SIDE = { narrow: 148, wide: 200 } as const;
const TWO_DIGITS = 99;

const s = styles({
  day: { row: true, align: 'center', gap: 10, h: 24, mb: 8 },
  rule: { grow: 1, h: 1, bg: 'border', me: -GAP },
  still: { w: '100%', aspect: 1, radius: 'mobile' },
  number: { absolute: true, start: 12, end: 8, bottom: 4 },
});

const numberRole = ({ episode }: SectionArrival) => (episode > TWO_DIGITS ? 'h1' : 'hero');

interface Arrived extends ArrivalDay {
  row: RowEntry;
}

function useArrived(entries: readonly RowEntry[]): Arrived[] {
  const t = useT();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  const days = arrivalDays(
    entries.map(({ arrival }) => arrival),
    { t, locale, now },
  );
  return entries.flatMap((row, at) => (days[at] ? [{ row, ...days[at] }] : []));
}

function Day({ day, opens }: Readonly<ArrivalDay>) {
  return (
    <Box style={s.day} aria-hidden>
      <Text variant="label" lines={1} opacity={opens ? 1 : 0} maxW={opens ? '100%' : 0}>
        {day}
      </Text>
      <Box style={s.rule} />
    </Box>
  );
}

interface StillProps {
  row: RowEntry;
  width: number;
  hovered: boolean;
}

function Still({ row, width, hovered }: Readonly<StillProps>) {
  const { arrival } = row;

  return (
    <TileArt row={row} art="backdrop" width={width} hovered={hovered} style={s.still}>
      <ArtScrim variant="deep" />
      {arrival ? (
        <Text variant={numberRole(arrival)} color="white" lines={1} style={s.number} onArt>
          {`E${arrival.episode}`}
        </Text>
      ) : null}
    </TileArt>
  );
}

function EpisodeTile({ arrived, side }: Readonly<{ arrived: Arrived; side: number }>) {
  const { row, day } = arrived;
  const t = useT();
  const news = arrivalNote(t, row);
  const spoken = [entryTitle(row.entry), row.note, day].filter(Boolean).join(', ');

  return (
    <Box w="100%">
      <Day {...arrived} />
      <TitleTile row={row} label={spoken} lift="page">
        {(hovered) => (
          <>
            <Still row={row} width={side * 2} hovered={hovered} />
            <Text variant="label" lines={1} mt={8}>
              {entryTitle(row.entry)}
            </Text>
            <Text variant="meta" color="textMuted" lines={1}>
              {news || '\u00a0'}
            </Text>
          </>
        )}
      </TitleTile>
    </Box>
  );
}

/** Shows that gained episodes, day by day, the latest episode's number across each picture. */
export function EpisodesShape({ renderHeading, entries }: Readonly<ShapeProps>) {
  const arrived = useArrived(entries);

  return (
    <SectionRoom>
      {({ wide, across }) => {
        const side = wide ? SIDE.wide : SIDE.narrow;
        return (
          <>
            {renderHeading()}
            <ShapeRail
              data={arrived}
              tileWidth={side}
              gap={GAP}
              edges={across}
              renderItem={(one) => <EpisodeTile arrived={one} side={side} />}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
