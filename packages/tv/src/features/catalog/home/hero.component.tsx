import type { MediaCard } from '@kromatv/client/media';
import { entryId, type HomeEntry, posterColors } from '@kromatv/core';
import {
  Box,
  colors,
  Img,
  RING_ROOM,
  ScrollMask,
  styles,
  tintGradient,
  useStyles,
  Veil,
} from '@kromatv/ui/kit';
import { HeroActions } from '#tv/features/catalog/home/hero-actions.component';
import { HeroCopy } from '#tv/features/catalog/home/hero-copy.component';
import { HeroDots } from '#tv/features/catalog/home/hero-dots.component';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';
import { useHeroKeys } from '#tv/features/catalog/home/use-hero-keys.hook';

const HERO_VEIL_HORIZONTAL = `linear-gradient(90deg, ${colors.bg} 5%, transparent 60%)`;
const HERO_VEIL_VERTICAL = `linear-gradient(0deg, ${colors.bg} 1%, transparent 48%)`;
const HERO_VEIL = `${HERO_VEIL_VERTICAL}, ${HERO_VEIL_HORIZONTAL}`;

const HERO_HEIGHT = 691;
const HERO_EMPTY_HEIGHT = 432;

export interface HeroProps {
  slides: readonly HeroSlide[];
  onPlay: (m: MediaCard) => void;
  onSelectEntry: (e: HomeEntry) => void;
  maskInset: number;
}

/** The home screen's cinematic spotlight, one entry at a time, or a spacer
 * while there is nothing to feature. Left on its first button and Right on its
 * last page through the entries. */
export function Hero({ slides, maskInset, ...presses }: Readonly<HeroProps>) {
  const s = useStyles(sDefinition);
  const keys = useHeroKeys(slides);
  const slide = slides[keys.index];
  if (!slide) {
    return <Box h={HERO_EMPTY_HEIGHT} />;
  }
  return (
    <Box h={HERO_HEIGHT}>
      <Img
        src={slide.backdrop}
        background={tintGradient(posterColors(entryId(slide.entry)))}
        position="50% 22%"
        priority
        fill
        layered
        opaque
      />
      <Veil ramp={HERO_VEIL} />
      <ScrollMask inset={maskInset} style={s.copy}>
        <HeroCopy slide={slide} />
        <HeroActions entry={slide.entry} keys={keys} {...presses} />
        <HeroDots slides={slides} index={keys.index} />
      </ScrollMask>
    </Box>
  );
}

const sDefinition = styles({
  copy: {
    position: 'absolute',
    start: 64 - RING_ROOM,
    bottom: 36 - RING_ROOM,
    zIndex: 2,
    maxWidth: 820 + RING_ROOM * 2,
    p: RING_ROOM,
  },
});
