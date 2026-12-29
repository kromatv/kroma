import { entryBackdrop, entryId } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  Box,
  color,
  gutter,
  Rail,
  Slideshow,
  styles,
  Text,
  useSettledValue,
  Veil,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { OpeningPicture } from '#tv/features/catalog/home/opening/opening-picture.component';
import { OpeningWords } from '#tv/features/catalog/home/opening/opening-words.component';
import { ArtTile } from '#tv/features/catalog/home/shapes/art-tile.component';
import { Band } from '#tv/features/catalog/home/shapes/band.component';
import type { SectionTitle } from '#tv/features/catalog/home/shapes/shape-props';
import { PAGE_ROOM, tilesAcross } from '#tv/features/catalog/home/shapes/tiles-across';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useClient } from '#tv/shared/navigation/router';
import { melt } from '#tv/shared/ui/melt';

const HEIGHT = 940;
const REST_MS = 140;
const { pitch: PITCH, width: WIDTH } = tilesAcross(PAGE_ROOM, 6);
const STOP_H = Math.round((WIDTH * 9) / 16);

const RAMP = [
  melt(180, { to: 30 }),
  melt(0, { from: 4, to: 66 }),
  `linear-gradient(90deg, ${color('bg/80')} 0%, ${color('bg/0')} 58%)`,
].join(', ');

const s = styles({
  stage: { h: HEIGHT },
  heading: { absolute: true, start: gutter.tv, top: 24 },
  words: { justify: 'flex-end', align: 'flex-start', px: gutter.tv, pb: STOP_H + 92 },
  stops: { absolute: true, start: 0, end: 0, bottom: 20 },
  stop: { w: WIDTH },
  picture: { h: STOP_H },
});

interface AlikeSlidesProps {
  entries: readonly SectionTitle[];
  onHold: (title: HeldTitle) => void;
}

function Stops(props: Readonly<AlikeSlidesProps & { onReach: (index: number) => void }>) {
  const { entries, onHold, onReach } = props;
  const client = useClient();
  const tileOf = useHomeTile(onHold);

  return (
    <Rail.Root onValueChange={onReach}>
      <Rail.List pitch={PITCH} height={STOP_H}>
        {entries.map((entry) => (
          <Box key={entryId(entry)} style={s.stop}>
            <ArtTile
              tile={tileOf(entry)}
              src={entryBackdrop(client, entry, WIDTH)}
              style={s.picture}
            />
          </Box>
        ))}
      </Rail.List>
    </Rail.Root>
  );
}

/** The titles like the one on screen as a slideshow: a small picture of each under the remote, and
 *  the one it is on over the whole page, which turns to the next with its words ahead of it. */
export function AlikeSlides({ entries, onHold }: Readonly<AlikeSlidesProps>) {
  const t = useT();
  const [reached, setReached] = useState(0);
  const page = useSettledValue(reached, REST_MS);

  return (
    <Band style={s.stage}>
      <Slideshow.Root count={entries.length} page={page} onPageChange={setReached} style={s.stage}>
        <Slideshow.Pictures>
          {(index) => (entries[index] ? <OpeningPicture entry={entries[index]} /> : null)}
        </Slideshow.Pictures>
        <Veil ramp={RAMP} />
        <Slideshow.Words style={s.words}>
          {(index) => (entries[index] ? <OpeningWords entry={entries[index]} note={null} /> : null)}
        </Slideshow.Words>
        <Text variant="headingTv" accessibilityRole="header" style={s.heading}>
          {t('content.similarTitles')}
        </Text>
        <Box style={s.stops}>
          <Stops entries={entries} onHold={onHold} onReach={setReached} />
        </Box>
      </Slideshow.Root>
    </Band>
  );
}
