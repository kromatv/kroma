import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { stillArt } from '#ui/lib/image/sample-art';
import { Slideshow } from './slideshow.component';

export const FILMS = ['The Lighthouse', 'Northern Pass', 'A Summer in Lisbon', 'The Last Train'];

const s = styles({
  frame: { w: '100%', radius: 'lg' },
  words: { justify: 'flex-end', p: 20, pb: 76 },
  next: { absolute: true, start: 20, bottom: 20 },
});

export interface FilmsProps {
  /** How many films the slideshow turns through. */
  slides?: number;
  height?: number;
}

function Named({ film }: Readonly<{ film: string | undefined }>) {
  return (
    <>
      <Slideshow.Drift speed={1.6}>
        <Text variant="label" onArt>
          Tonight
        </Text>
      </Slideshow.Drift>
      <Slideshow.Drift speed={1.2}>
        <Text variant="title" onArt>
          {film}
        </Text>
      </Slideshow.Drift>
    </>
  );
}

/** Films whose name crosses faster than their picture. */
export function Films({ slides = FILMS.length, height = 320 }: Readonly<FilmsProps>) {
  const [page, setPage] = useState(0);

  return (
    <Slideshow.Root
      count={slides}
      page={page}
      onPageChange={setPage}
      accessibilityLabel="Tonight"
      style={[s.frame, { height }]}
    >
      <Slideshow.Pictures>
        {(index) => <Img src={stillArt(index)} fill layered />}
      </Slideshow.Pictures>
      <Slideshow.Words style={s.words}>{(index) => <Named film={FILMS[index]} />}</Slideshow.Words>
      <Box style={s.next}>
        <Button variant="glass" onPress={() => setPage((page + 1) % slides)}>
          Next film
        </Button>
      </Box>
    </Slideshow.Root>
  );
}
