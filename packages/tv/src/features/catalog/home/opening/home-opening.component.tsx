import {
  Box,
  colors,
  gutter,
  ScrollMask,
  Slideshow,
  styles,
  useSettledValue,
  Veil,
} from '@kromatv/ui/kit';
import { EntryClip } from '#tv/features/catalog/entry-clip.component';
import { HeroActions } from '#tv/features/catalog/home/hero-actions.component';
import type { HeroProps } from '#tv/features/catalog/home/hero.component';
import { type HeroKeys, useHeroKeys } from '#tv/features/catalog/home/use-hero-keys.hook';
import { OpeningPicture } from './opening-picture.component';
import { OpeningStrip } from './opening-strip.component';
import { OpeningWords } from './opening-words.component';

const HEIGHT = 940;
const TURN_MS = 1400;
const VEIL = [
  `linear-gradient(0deg, ${colors.bg} 1%, transparent 52%)`,
  `linear-gradient(90deg, ${colors.bg} 4%, transparent 60%)`,
].join(', ');

const s = styles({
  empty: { h: 432 },
  stage: { h: HEIGHT },
  fill: { fill: true },
  words: { justify: 'flex-end', align: 'flex-start', px: gutter.tv, pb: 176 },
  foot: {
    absolute: true,
    start: gutter.tv,
    end: gutter.tv,
    bottom: 60,
    row: true,
    align: 'flex-end',
    gap: 60,
  },
});

/** The titles the home opens on, a screen of pictures that turn into one another behind the buttons. */
export function HomeOpening({ slides, maskInset, ...presses }: Readonly<HeroProps>) {
  const keys = useHeroKeys(slides);
  const shown = slides[keys.index];
  if (!shown) {
    return <Box style={s.empty} />;
  }
  return (
    <Slideshow.Root
      count={slides.length}
      page={keys.index}
      onPageChange={keys.turnTo}
      style={s.stage}
    >
      <Slideshow.Pictures>
        {(index) => (slides[index] ? <OpeningPicture entry={slides[index].entry} /> : null)}
      </Slideshow.Pictures>
      <OpeningClip slides={slides} keys={keys} />
      <Veil ramp={VEIL} />
      <ScrollMask inset={maskInset} style={s.fill}>
        <Slideshow.Words style={s.words}>
          {(index) => (slides[index] ? <OpeningWords {...slides[index]} /> : null)}
        </Slideshow.Words>
        <Box style={s.foot}>
          <HeroActions entry={shown.entry} keys={keys} {...presses} />
          <OpeningStrip slides={slides} index={keys.index} onPick={keys.turnTo} />
        </Box>
      </ScrollMask>
    </Slideshow.Root>
  );
}

interface OpeningClipProps extends Pick<HeroProps, 'slides'> {
  keys: HeroKeys;
}

function OpeningClip({ slides, keys }: Readonly<OpeningClipProps>) {
  const at = useSettledValue(keys.index, TURN_MS);
  const slide = slides[at];
  return slide ? (
    <EntryClip entry={slide.entry} watched={keys.held && at === keys.index} {...keys.clip} />
  ) : null;
}
