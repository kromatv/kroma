const WIDE_STAGE = 1600;

const DESK = {
  eyebrow: 'overline',
  title: 'h1',
  meta: 'label',
  mark: 'label',
  overview: 'body',
  button: 'lg',
  gutter: 56,
  foot: 56,
  head: 36,
  copy: 680,
} as const;

const TIERS = {
  tv: {
    eyebrow: 'overlineTv',
    title: 'bannerTv',
    meta: 'labelTv',
    mark: 'strongTv',
    overview: 'bodyTv',
    button: 'tv',
    gutter: 80,
    foot: 76,
    head: 56,
    copy: 900,
  },
  wide: { ...DESK, title: 'bannerTv', gutter: 80, foot: 76, head: 56, copy: 760 },
  desk: DESK,
} as const;

export type PostPlayTier = (typeof TIERS)[keyof typeof TIERS];

interface Seat {
  stageWidth: number;
  /** The stage is a television's, read from a sofa. */
  tv: boolean;
}

/** How the end screen is typed: for three metres on a television, for a desk
 * everywhere else, with a larger title on a wide stage. */
export function tierOf({ stageWidth, tv }: Seat): PostPlayTier {
  if (tv) {
    return TIERS.tv;
  }
  return stageWidth >= WIDE_STAGE ? TIERS.wide : TIERS.desk;
}
