import { Box, classes, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image } from '#web/shared/ui';

const VEIL = 'color-mix(in srgb, var(--kroma-bg) 78%, transparent)';

const sDefinition = styles({
  band: {
    position: 'relative',
    overflow: 'hidden',
    marginStart: 'calc(var(--gutter-web) * -1)',
    marginEnd: 'calc(var(--gutter-web) * -1)',
    mt: 24,
    paddingStart: 'var(--gutter-web)',
    paddingEnd: 'var(--gutter-web)',
    py: { base: 48, lg: 64 },
  },
  ambient: {
    fill: true,
    filter: 'blur(72px) saturate(1.6)',
    transform: [{ scale: 1.3 }],
  },
  veil: {
    backgroundImage: [
      'linear-gradient(180deg, var(--kroma-bg) 0%, transparent 24%, transparent 76%, var(--kroma-bg) 100%),',
      `linear-gradient(${VEIL}, ${VEIL})`,
    ].join(' '),
  },
  content: { position: 'relative' },
});

export interface SpotlightBandProps {
  label: string;
  art: string;
  fallback: string;
  contentStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** A band across the whole page, tinted by its artwork: the art is blurred
 * into a wash and held under a veil of the page ground, so whatever the band
 * says reads the same on a white still as on a black one. */
export function SpotlightBand({
  label,
  art,
  fallback,
  contentStyle,
  children,
}: Readonly<SpotlightBandProps>) {
  const s = useStyles(sDefinition);

  return (
    <section className={classes(s.band)} aria-label={label}>
      <Box pointerEvents="none" style={s.ambient}>
        <Image src={art} background={fallback} fit="cover" fill />
      </Box>
      <Box fill pointerEvents="none" style={s.veil} />
      <Box style={[s.content, contentStyle]}>{children}</Box>
    </section>
  );
}
