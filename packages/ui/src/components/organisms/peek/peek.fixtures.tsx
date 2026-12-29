import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { posterArt, stillArt } from '#ui/lib/image/sample-art';
import { Peek } from './peek.component';

const POSTER_W = 220;

const s = styles({
  tile: { w: 132, aspect: 2 / 3, radius: 'lg', overflow: 'hidden' },
  stage: { fill: true, row: true, wrap: true, align: 'center', justify: 'center', gap: 40, p: 32 },
  poster: { w: '100%', aspect: 2 / 3, radius: 'xl', overflow: 'hidden' },
  shade: { fill: true, bg: 'black/60' },
  words: { maxW: 420, gap: 14 },
});

export interface FilmPeekProps {
  open: boolean;
  onClose: () => void;
}

/** The Lighthouse, over the whole screen. */
export function FilmPeek({ open, onClose }: Readonly<FilmPeekProps>) {
  return (
    <Peek.Root open={open} onClose={onClose} title="The Lighthouse">
      <Peek.Ground>
        <Img src={stillArt(0)} fill />
        <Box style={s.shade} />
      </Peek.Ground>
      <Box style={s.stage}>
        <Peek.Picture width={POSTER_W}>
          <Box style={s.poster}>
            <Img src={posterArt(0)} fill />
          </Box>
        </Peek.Picture>
        <Box style={s.words}>
          <Peek.Rise>
            <Text variant="title" onArt>
              The Lighthouse
            </Text>
          </Peek.Rise>
          <Peek.Rise turn={1}>
            <Text onArt>Two keepers, one winter, and a light that must not go out.</Text>
          </Peek.Rise>
          <Peek.Rise turn={2}>
            <Button variant="primary" autoFocus label="Play" onPress={onClose} />
          </Peek.Rise>
        </Box>
      </Box>
    </Peek.Root>
  );
}

/** A film that opens over the screen from its button. */
export function PeekDemo({ children }: Readonly<{ children?: ReactNode }>) {
  const [open, setOpen] = useState(false);

  return (
    <Box>
      <Button variant="glass" label="Look at the film" onPress={() => setOpen(true)} />
      <FilmPeek open={open} onClose={() => setOpen(false)} />
      {children}
    </Box>
  );
}
