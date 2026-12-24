import { Box } from '#ui/components/atoms/box';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import type { Px } from '#ui/components/organisms/player/lib/metrics';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { Radius } from '#ui/core/tokens';
import { gradient } from '#ui/lib/style/css';
import type { CountdownCardProps } from './countdown-card.component';
import { CountdownRing, type RingSize } from './countdown-ring.component';

const FULL_RING: RingSize = { ring: 54, thickness: 6, disc: 42, digits: 19 };
const COMPACT_RING: RingSize = { ring: 36, thickness: 4, disc: 28, digits: 14 };

const ART_FILL = 'linear-gradient(135deg, rgba(244,182,66,0.16), rgba(20,18,22,0.96))';
const VIGNETTE = 'radial-gradient(120% 120% at 50% 25%, transparent, rgba(0,0,0,0.5))';

const sDefinition = styles({
  vignette: { pointerEvents: 'none' },
  eyebrow: {
    font: 'ui',
    fontWeight: '700',
    letterSpacing: 1.76,
    textTransform: 'uppercase',
  },
  title: {
    mt: 4,
    font: 'display',
    fontWeight: '700',
  },
  subtitle: { mt: 3, font: 'ui', fontWeight: '600' },
});

type HeadProps = Readonly<
  Pick<CountdownCardProps, 'art' | 'eyebrow' | 'title' | 'subtitle' | 'secondsLeft' | 'total'> & {
    px: Px;
    radius: Radius;
  }
>;

/** The artwork with the ring on it, over the words. */
export function PictureHead({ art, secondsLeft, total, px, radius, ...words }: HeadProps) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Box h={px(150)} mb={px(16)} radius={radius} overflow="hidden">
        <Img src={art ?? null} background={ART_FILL} fill />
        <Box fill style={[s.vignette, gradient(VIGNETTE)]} />
        {secondsLeft == null ? null : (
          <Box absolute start={px(14)} bottom={px(14)}>
            <CountdownRing secondsLeft={secondsLeft} total={total} size={FULL_RING} px={px} />
          </Box>
        )}
      </Box>
      <Words {...words} />
    </>
  );
}

/** The ring beside the words, for a stage too short for the artwork. */
export function CompactHead({ secondsLeft, total, px, ...words }: HeadProps) {
  return (
    <Box row align="center" gap={px(12)}>
      {secondsLeft == null ? null : (
        <CountdownRing secondsLeft={secondsLeft} total={total} size={COMPACT_RING} px={px} />
      )}
      <Box flex minW={0}>
        <Words {...words} />
      </Box>
    </Box>
  );
}

function Words({
  eyebrow,
  title,
  subtitle,
}: Readonly<Pick<CountdownCardProps, 'eyebrow' | 'title' | 'subtitle'>>) {
  const s = useStyles(sDefinition);
  const sized = useChromeText();
  return (
    <>
      <Text style={[s.eyebrow, sized('cardEyebrow')]} color="text/50">
        {eyebrow}
      </Text>
      <Text lines={1} style={[s.title, sized('cardTitle')]}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[s.subtitle, sized('note')]} color="accentText">
          {subtitle}
        </Text>
      ) : null}
    </>
  );
}
