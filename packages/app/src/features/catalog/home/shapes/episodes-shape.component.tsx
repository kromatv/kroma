import { arrivalDay, arrivalNote, entryTitle } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { styles, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { RowEntry } from '../row-entry';
import { TileArt, TitleTile } from '../title-tile.component';
import { SectionRoom } from './section-room.component';
import type { ShapeProps } from './shape-props';
import { ShapeRail } from './shape-rail.component';

const GAP = 12;
const SIDE = { narrow: 156, wide: 208 } as const;

const s = styles({ still: { w: '100%', aspect: 1, radius: 'mobile' } });

interface Arrived {
  row: RowEntry;
  /** Which episode it is, or how many came at once. */
  news: string;
  day: string;
}

function useArrived(entries: readonly RowEntry[]): Arrived[] {
  const t = useT();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  return entries.map((row) => ({
    row,
    news: arrivalNote(t, row),
    day: row.arrival ? arrivalDay(row.arrival.at, { t, locale, now }) : '',
  }));
}

function EpisodeTile({ row, news, day, side }: Readonly<Arrived & { side: number }>) {
  const title = entryTitle(row.entry);

  return (
    <TitleTile row={row} label={[title, news, day].filter(Boolean).join(', ')} lift="page">
      {(hovered) => (
        <>
          <TileArt row={row} art="backdrop" width={side * 2} hovered={hovered} style={s.still} />
          <Text variant="label" lines={2} mt={10}>
            {title}
          </Text>
          {news ? (
            <Text variant="meta" lines={2} mt={2}>
              {news}
            </Text>
          ) : null}
          {day ? (
            <Text variant="meta" color="textMuted" lines={1} mt={2}>
              {day}
            </Text>
          ) : null}
        </>
      )}
    </TitleTile>
  );
}

/** Shows that gained episodes: under each picture, which episode came and when. */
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
              renderItem={(one) => <EpisodeTile {...one} side={side} />}
            />
          </>
        );
      }}
    </SectionRoom>
  );
}
