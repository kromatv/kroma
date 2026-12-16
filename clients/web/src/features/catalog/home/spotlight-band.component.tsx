import { usePageWidth } from '@kromatv/app';
import { Box, classes, styles, useBreakpoint, useStyles } from '@kromatv/ui/kit';
import { createContext, type ReactNode, useContext } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Image } from '#web/shared/ui';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';

const INSET_X = { base: 20, md: 20, lg: 40, tv: 40 } as const;
const BESIDE_ROOM = 760;
const VEIL = 'color-mix(in srgb, var(--kroma-bg) 78%, transparent)';

const sDefinition = styles({
  band: { position: 'relative', overflow: 'hidden' },
  bleed: {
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
  inset: {
    px: INSET_X,
    py: { base: 24, lg: 36 },
    radius: 'xl',
  },
  content: { position: 'relative' },
});

const Inset = createContext(false);

/** Draws every spotlight under it inside the content box rather than across the
 * whole page: a rounded panel with a margin of its own, shorter, nothing in it
 * running past its edge. */
export function SpotlightInset({ children }: Readonly<{ children: ReactNode }>) {
  return <Inset.Provider value>{children}</Inset.Provider>;
}

/** Whether the spotlight being drawn sits inside the content box. */
export function useSpotlightInset(): boolean {
  return useContext(Inset);
}

/** Whether the band has the room to set its words and its picture side by
 * side rather than one above the other: the page's width less its gutters and
 * the panel's own padding, so a wide window with the sidebar open can still
 * stack them. */
export function useSpotlightBeside(): boolean {
  const step = useBreakpoint();
  const panel = useSpotlightInset() ? 2 * INSET_X[step] : 0;
  return usePageWidth() - 2 * PAGE_GUTTER[step] - panel >= BESIDE_ROOM;
}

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
  const inset = useSpotlightInset();

  return (
    <section className={classes(s.band, inset ? s.inset : s.bleed)} aria-label={label}>
      <Box pointerEvents="none" style={s.ambient}>
        <Image src={art} background={fallback} fit="cover" fill />
      </Box>
      <Box fill pointerEvents="none" style={s.veil} />
      <Box style={[s.content, contentStyle]}>{children}</Box>
    </section>
  );
}
