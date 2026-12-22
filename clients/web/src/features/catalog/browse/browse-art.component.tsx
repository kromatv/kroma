import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { useCrossfade } from '#web/shared/lib/style/use-crossfade.hook';
import { Image } from '#web/shared/ui';

const sDefinition = styles({
  glow: {
    fill: true,
    pointerEvents: 'none',
    backgroundImage: [
      'radial-gradient(46% 95% at 12% 0%,',
      'color-mix(in srgb, var(--kroma-accent-wash) 17%, transparent), transparent 64%),',
      'radial-gradient(42% 85% at 88% 0%, rgba(96, 78, 214, 0.15), transparent 64%)',
    ].join(' '),
    maskImage: 'linear-gradient(90deg, transparent, #000 4rem)',
    WebkitMaskImage: 'linear-gradient(90deg, transparent, #000 4rem)',
  },
  scrim: {
    backgroundImage: [
      'linear-gradient(90deg, var(--kroma-bg) 4%,',
      'color-mix(in srgb, var(--kroma-bg) 45%, transparent) 36%, transparent 66%),',
      'linear-gradient(0deg, var(--kroma-bg) 6%,',
      'color-mix(in srgb, var(--kroma-bg) 30%, transparent) 38%, transparent 64%)',
    ].join(' '),
  },
  breathe: {
    fill: true,
    pointerEvents: 'none',
    animationKeyframes: 'kroma-breathe',
    animationDuration: '7s',
    animationTimingFunction: 'var(--ease-out)',
    animationIterationCount: 'infinite',
    backgroundImage:
      'radial-gradient(58% 68% at 76% 28%, color-mix(in srgb, var(--kroma-accent-wash) 13%, transparent), transparent 62%)',
  },
  fadeIn: {
    fill: true,
    animationKeyframes: 'fade-in',
    animationDuration: '900ms',
    animationTimingFunction: 'var(--ease-out)',
  },
});

const FOCUS = 'center 22%';

/** What stands behind a browse page's heading: the artwork `src`, crossfaded
 * from the one before it, or a wash of colour when there is none. */
export function BrowseArt({ src }: Readonly<{ src: string | null }>) {
  const s = useStyles(sDefinition);
  const previous = useCrossfade(src);
  if (!src) {
    return <Box style={s.glow} />;
  }
  return (
    <>
      {previous ? <Image src={previous} fit="cover" position={FOCUS} fill /> : null}
      <Box key={src} style={s.fadeIn}>
        <Image src={src} fit="cover" position={FOCUS} fill />
      </Box>
      <Box fill pointerEvents="none" style={s.scrim} />
      <Box style={s.breathe} />
    </>
  );
}
