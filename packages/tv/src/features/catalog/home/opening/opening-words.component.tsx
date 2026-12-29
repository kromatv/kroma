import { entryMetadata, synopsisLead } from '@kromatv/core';
import { Box, Slideshow, styles, Text } from '@kromatv/ui/kit';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';
import { EntryLine } from '#tv/features/catalog/home/shapes/entry-line.component';
import { Reason } from '#tv/features/catalog/home/shapes/reason.component';
import { TitleName } from '#tv/features/catalog/home/shapes/title-name.component';

const STORY = 200;
const LOGO = { width: 680, height: 190 } as const;
const SPEED = { name: 1.2, facts: 1.6 } as const;

const s = styles({
  under: { gap: 16, mt: 24, maxW: 900 },
});

/** The title's name, and under it, faster, its facts, why it is there and its story. */
export function OpeningWords({ entry, note }: Readonly<Pick<HeroSlide, 'entry' | 'note'>>) {
  const story = synopsisLead(entryMetadata(entry)?.overview, STORY);

  return (
    <>
      <Slideshow.Drift speed={SPEED.name}>
        <TitleName entry={entry} variant="heroTv" {...LOGO} />
      </Slideshow.Drift>
      <Slideshow.Drift speed={SPEED.facts}>
        <Box style={s.under}>
          <EntryLine entry={entry} />
          {note ? <Reason note={note} /> : null}
          {story ? (
            <Text variant="bodyTv" color="text/82" lines={3}>
              {story}
            </Text>
          ) : null}
        </Box>
      </Slideshow.Drift>
    </>
  );
}
