import { entryId, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Img, PressArea, styles, tintGradient } from '@kromatv/ui/kit';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';

const s = styles({
  strip: { row: true, flex: true, justify: 'flex-end', gap: 14 },
  stop: { flex: true, maxW: 148, gap: 12 },
  art: { w: '100%', aspect: 16 / 9, radius: 'lg', overflow: 'hidden', opacity: 0.5 },
  up: { opacity: 1 },
  bar: { h: 4, radius: 'pill', bg: 'white/30' },
  barUp: { bg: 'white' },
  press: { fill: true },
});

interface OpeningStripProps {
  slides: readonly HeroSlide[];
  index: number;
  onPick: (index: number) => void;
}

/** The titles the opening turns through, the one in view lit. Nothing for a single one. A pointer
 * picks one; the remote turns through them from the buttons. */
export function OpeningStrip({ slides, index, onPick }: Readonly<OpeningStripProps>) {
  const t = useT();
  if (slides.length < 2) {
    return null;
  }
  return (
    <Box
      style={s.strip}
      role="img"
      accessibilityLabel={t('content.heroPosition', { current: index + 1, total: slides.length })}
    >
      {slides.map(({ entry, backdrop }, at) => {
        const up = at === index;
        return (
          <Box key={entryId(entry)} style={s.stop}>
            <Box style={[s.art, up ? s.up : null]}>
              <Img src={backdrop} background={tintGradient(posterColors(entryId(entry)))} fill />
            </Box>
            <Box style={[s.bar, up ? s.barUp : null]} />
            <PressArea onPress={() => onPick(at)} style={s.press} />
          </Box>
        );
      })}
    </Box>
  );
}
