// A stage this wide is a television. Below it the same layout is typed for a
// desk, which is the only difference between the two.
const TV_STAGE = 1600;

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
  desk: {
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
  },
} as const;

export type PostPlayTier = (typeof TIERS)[keyof typeof TIERS];

/** How the end screen is typed: for three metres on a stage as wide as a
 * television, for a desk below it. */
export function tierOf(stageWidth: number): PostPlayTier {
  return stageWidth >= TV_STAGE ? TIERS.tv : TIERS.desk;
}
