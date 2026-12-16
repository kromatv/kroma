import { sizedImageUrl } from '@kromatv/core';
import { Box, styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { Image } from '#web/shared/ui';

// Reading frost light + wide so the backdrop still reads through. The mask
// stops are a min() of a percentage and a rem: on a phone the rem stops alone
// would cover the whole viewport.
const FROST_MASK =
  'linear-gradient(90deg, #000 0%, #000 min(35%, 22rem), transparent min(100%, 68rem))';

const ground = (alpha: number) => `color-mix(in srgb, var(--kroma-bg) ${alpha}%, transparent)`;

/** How far past the gutter the hero holds its dark ground from `md`: the
 * poster, the gap and the text column. Text set further out sits on the art. */
export const HERO_TEXT_END = 880;

const COLUMN_END = `calc(var(--gutter-web) + ${HERO_TEXT_END}px)`;
const PHONE_ART = 460;

/** Where a phone's text column starts in the hero: the artwork shows clear
 * above it and the ground under it is already dark. */
export const PHONE_COPY_TOP = 196;

const sDefinition = styles({
  vignette: {
    backgroundImage: 'radial-gradient(125% 125% at 80% 22%, transparent 38%, var(--kroma-bg) 94%)',
  },
  sideFade: {
    backgroundImage: [
      `linear-gradient(90deg, ${ground(92)} 0,`,
      `${ground(80)} calc(var(--gutter-web) + 280px),`,
      `${ground(74)} ${COLUMN_END},`,
      `transparent calc(${COLUMN_END} + 320px))`,
    ].join(' '),
  },
  bottomFade: {
    backgroundImage: 'linear-gradient(0deg, var(--kroma-bg) 3%, transparent 46%)',
  },
  frost: {
    fill: true,
    backdropFilter: 'blur(2px)',
    WebkitBackdropFilter: 'blur(2px)',
    backgroundImage: ['linear-gradient(to top,', `${ground(58)} 0%,`, `${ground(34)} 100%)`].join(
      ' ',
    ),
    maskImage: FROST_MASK,
    WebkitMaskImage: FROST_MASK,
  },
  band: { position: 'absolute', top: 0, start: 0, end: 0, height: PHONE_ART },
  bandFade: {
    backgroundImage: [
      'linear-gradient(180deg, transparent 0,',
      `${ground(18)} 72px,`,
      `${ground(52)} 136px,`,
      `${ground(82)} ${PHONE_COPY_TOP}px,`,
      `${ground(88)} 320px,`,
      `var(--kroma-bg) ${PHONE_ART}px)`,
    ].join(' '),
  },
});

/** Layered backdrop + scrims for the cinematic `DetailHero`. The text sits on
 * an *unknown* key-art image, so the scrims hold a dark ground under the whole
 * text column whatever the art (white included) and let the art show past it:
 * beside the column from `md`, above it in a band on a phone. */
export function HeroBackdrop({
  backdrop,
  gradient: art,
}: Readonly<{ backdrop: string | null; gradient: string }>) {
  const s = useStyles(sDefinition);
  const wide = useBreakpoint() !== 'base';

  const sized = sizedImageUrl(backdrop, typeof window !== 'undefined' ? window.innerWidth : 960);
  const image = <Image src={sized} fit="cover" background={art} fill priority />;
  if (!wide) {
    return (
      <Box style={s.band}>
        {image}
        <Box fill style={s.bandFade} />
      </Box>
    );
  }
  return (
    <>
      {image}
      <Box fill style={s.vignette} />
      <Box fill style={s.sideFade} />
      <Box fill style={s.bottomFade} />
      <Box style={s.frost} />
    </>
  );
}
