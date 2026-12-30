import { backdropBlur, color, styles, sv } from '@kromatv/ui/kit';

const ROW = {
  row: true,
  align: 'center',
  gap: 12,
  radius: 'xl',
  p: 14,
  border: 'white/5',
  '@md': { gap: 20 },
} as const;

/** How wide the picture of an episode is drawn beside its words. */
export const STILL_WIDTH = 200;

/** The looks the row of an owned episode and the row of a gap share. */
export const episodeRowStyles = styles({
  bold: { fontWeight: '700' },
  still: {
    w: 128,
    aspect: 16 / 9,
    shrink: 0,
    center: true,
    overflow: 'hidden',
    radius: 'md',
    '@md': { w: STILL_WIDTH },
  },
  pending: { ...ROW, bg: 'white/1.5' },
  room: { w: 44, shrink: 0, '@md': { w: 108 } },
  buttons: {
    absolute: true,
    end: 14,
    top: 0,
    bottom: 0,
    row: true,
    align: 'center',
    gap: 20,
    pointerEvents: 'box-none',
  },
  dimmed: { opacity: 0.6 },
  play: {
    center: true,
    w: 44,
    h: 44,
    radius: 'circle',
    bg: 'bg/50',
    ...backdropBlur(2),
    'group:hover': { transform: [{ scale: 1.1 }] },
  },
  scrim: {
    backgroundImage: `linear-gradient(170deg, ${color('black/5')}, ${color('black/45')})`,
  },
});

/** The row of an owned episode, edged once it is watched. */
export const episodeRow = sv({
  base: { ...ROW, bg: 'white/2.5', ':hover': { bg: 'white/6' } },
  variants: {
    watched: {
      true: { border: 'accent/30', ':focus': { borderColor: 'transparent' } },
      false: {},
    },
  },
  defaults: { watched: false },
});

/** The row of a gap the viewer can ask for, tinted once it is picked. */
export const missingRow = sv({
  base: { ...ROW, bg: 'white/1.5', ':hover': { bg: 'white/5' } },
  variants: {
    selected: {
      true: { border: 'accent/45', bg: 'accentWash/8', ':focus': { borderColor: 'transparent' } },
      false: {},
    },
  },
  defaults: { selected: false },
});
