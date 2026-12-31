import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { posterArt } from '#ui/lib/image/sample-art';
import { CenterRail } from './center-rail.component';

export const PICKS = [
  { name: 'The Lighthouse', why: 'Because you like the sea' },
  { name: 'Northern Pass', why: 'New this week' },
  { name: 'A Summer in Lisbon', why: 'Short enough for tonight' },
  { name: 'The Last Train', why: 'Seen twice in this house' },
  { name: 'Paper Birds', why: 'On your list since March' },
] as const;

const s = styles({
  row: { w: '100%', py: 16 },
  poster: { w: '100%', aspect: 2 / 3, radius: 'mobileLarge', overflow: 'hidden' },
  words: { mt: 12, minH: 52 },
  said: { align: 'center', gap: 4, px: 24 },
});

export interface PicksProps {
  /** How wide a poster is, in px. */
  width?: number;
  gap?: number;
  onOpen?: (film: string) => void;
}

type Film = (typeof PICKS)[number];

interface PosterProps extends Pick<PicksProps, 'onOpen'> {
  film: Film;
  index: number;
}

function Poster({ film, index, onOpen }: Readonly<PosterProps>) {
  return (
    <Focusable label={film.name} onPress={() => onOpen?.(film.name)} style={s.poster}>
      <Img src={posterArt(index)} fill />
    </Focusable>
  );
}

function Said({ film }: Readonly<{ film: Film }>) {
  return (
    <Box style={s.said}>
      <Text variant="title">{film.name}</Text>
      <Text variant="meta" color="textMuted">
        {film.why}
      </Text>
    </Box>
  );
}

const shown = (index: number) => PICKS[index] ?? PICKS[0];

/** Posters one at a time, each with its name and why it was picked. */
export function Picks({ width = 220, gap = 4, onOpen }: Readonly<PicksProps>) {
  const [page, setPage] = useState(0);

  return (
    <CenterRail.Root
      count={PICKS.length}
      page={page}
      onPageChange={setPage}
      width={width}
      gap={gap}
      style={s.row}
    >
      <CenterRail.Items>
        {(index) => <Poster film={shown(index)} index={index} onOpen={onOpen} />}
      </CenterRail.Items>
      <CenterRail.Words style={s.words}>{(index) => <Said film={shown(index)} />}</CenterRail.Words>
    </CenterRail.Root>
  );
}
