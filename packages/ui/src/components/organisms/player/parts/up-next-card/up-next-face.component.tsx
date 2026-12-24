import { hashString } from '@kromatv/core';
import { Box } from '#ui/components/atoms/box';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import { style, styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { gradient } from '#ui/lib/style/css';
import type { UpNextItem } from './up-next-card.component';

/** What stands in for a still until it loads, or where there is none. */
export function placeholderGradient(id: string): string {
  const tilt = 138 + (hashString(id) % 54);
  return `linear-gradient(${tilt}deg, rgba(244,182,66,0.16) 0%, rgba(20,18,22,0.96) 64%)`;
}

// Dark at the foot, clear at the head: the caption sits IN the still, so the
// artwork has to give it a floor to be read against.
const VIGNETTE = style(
  gradient(
    'linear-gradient(180deg, rgba(0,0,0,0.05) 38%, rgba(0,0,0,0.62) 76%, rgba(0,0,0,0.88) 100%)',
  ),
);

const sDefinition = styles({
  face: {
    absolute: true,
    top: 0,
    end: 0,
    bottom: 0,
    start: 0,
    radius: 'xl',
    overflow: 'hidden',
    bg: 'surface1',
  },
  vignette: { pointerEvents: 'none' },
  category: {
    font: 'ui',
    fontWeight: '700',
    letterSpacing: 0.99,
    textTransform: 'uppercase',
  },
  title: {
    font: 'ui',
    fontWeight: '700',
    color: 'white',
  },
  subtitle: { font: 'ui', fontWeight: '500' },
});

/** The card's face: artwork, its scrim, and the caption ON it.
 *
 * Inside rather than under: a caption below the still is outside the control,
 * so the ring boxed the picture and left the words out of it, and the focus
 * scale slid them into the row beneath. */
export function UpNextFace({ item }: Readonly<{ item: UpNextItem }>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  return (
    <Box style={s.face}>
      {/* Eager: the sheet slides in on a transform, and a lazily loaded image
          inside a translated box is one the browser never decides is visible -
          every row but the first stayed a gradient. */}
      <Img src={item.posterUrl ?? null} background={placeholderGradient(item.id)} fill priority />
      <Box fill style={[s.vignette, VIGNETTE]} />
      <Box absolute start={14} end={14} bottom={12} gap={2}>
        {item.categoryLabel ? (
          <Text lines={1} style={[s.category, sized('cardEyebrow')]} color="accentText">
            {item.categoryLabel}
          </Text>
        ) : null}
        <Text lines={1} style={[s.title, sized('faceTitle')]}>
          {item.title}
        </Text>
        {item.subtitle ? (
          <Text lines={1} style={[s.subtitle, sized('note')]} color="white/72">
            {item.subtitle}
          </Text>
        ) : null}
      </Box>
    </Box>
  );
}
