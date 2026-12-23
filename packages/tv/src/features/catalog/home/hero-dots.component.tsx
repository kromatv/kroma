import { entryId } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';

const DOT = 8;
const DOT_SHOWN = 28;

interface HeroDotsProps {
  slides: readonly HeroSlide[];
  index: number;
}

/** Which of the hero's entries is shown, one dot each. Nothing for a single one. */
export function HeroDots({ slides, index }: Readonly<HeroDotsProps>) {
  const t = useT();
  if (slides.length < 2) {
    return null;
  }
  return (
    <Box
      row
      gap={DOT}
      mt={24}
      role="img"
      accessibilityLabel={t('content.heroPosition', { current: index + 1, total: slides.length })}
    >
      {slides.map((each, at) => (
        <Box
          key={entryId(each.entry)}
          w={at === index ? DOT_SHOWN : DOT}
          h={DOT}
          radius="pill"
          bg={at === index ? 'accent' : 'text/30'}
        />
      ))}
    </Box>
  );
}
