import { arrivalDay, arrivalNote, entryBackdrop, entryId, entryTitle } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, Rail, styles, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { type HomeTile, useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { useClient } from '#tv/shared/navigation/router';
import { ArtTile } from './art-tile.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { PAGE_ROOM, tilesAcross } from './tiles-across';

const { pitch: PITCH, width: SIDE } = tilesAcross(PAGE_ROOM, 6);
const WORDS = 124;
const STILL_W = 640;

const s = styles({ still: { h: SIDE }, words: { pt: 14, px: 2, gap: 2 } });

interface Arrived {
  entry: SectionTitle;
  /** Which episode it is, or how many came at once. */
  news: string;
  day: string;
}

function useArrived({ items, arrivals, notes }: ShapeProps['section']): Arrived[] {
  const t = useT();
  const locale = useLocale();
  const [now] = useState(() => new Date());
  return items.map((entry) => {
    const id = entryId(entry);
    const arrival = arrivals[id];
    return {
      entry,
      news: arrivalNote(t, { note: notes[id], arrival }),
      day: arrival ? arrivalDay(arrival.at, { t, locale, now }) : '',
    };
  });
}

function Words({ entry, news, day }: Readonly<Arrived>) {
  return (
    <Box style={s.words}>
      <Text variant="labelTv" lines={1}>
        {entryTitle(entry)}
      </Text>
      {news ? (
        <Text variant="metaTv" lines={1}>
          {news}
        </Text>
      ) : null}
      {day ? (
        <Text variant="metaTv" color="textMuted" lines={1}>
          {day}
        </Text>
      ) : null}
    </Box>
  );
}

function EpisodeTile({ tile, ...arrived }: Readonly<Arrived & { tile: HomeTile }>) {
  const client = useClient();
  const { entry, news, day } = arrived;

  return (
    <ArtTile
      tile={tile}
      label={[tile.title, news, day].filter(Boolean).join(', ')}
      src={entryBackdrop(client, entry, STILL_W)}
      style={s.still}
      under={<Words {...arrived} />}
    />
  );
}

/** Shows that gained episodes: under each picture, which episode came and when. */
export function EpisodesShape({ section, onHold }: Readonly<ShapeProps>) {
  const tileOf = useHomeTile(onHold);
  const arrived = useArrived(section);

  return (
    <HomeRow title={section.title} reason={section.reason}>
      <Rail.List pitch={PITCH} height={SIDE + WORDS}>
        {arrived.map((one) => (
          <EpisodeTile key={entryId(one.entry)} {...one} tile={tileOf(one.entry)} />
        ))}
      </Rail.List>
    </HomeRow>
  );
}
