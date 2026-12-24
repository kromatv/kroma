import { type StyleDecl, svFor, useSv, type Variant } from '#ui/core';
import { typeSpec as textRoles } from '#ui/core/tokens';
import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Spinner } from '#ui/components/atoms/spinner';
import { Text } from '#ui/components/atoms/text';

type BadgeTone = Variant<typeof badgeVariants, 'tone'>;

const badgeVariants = svFor<{
  root: StyleDecl;
  label: StyleDecl;
  glyph: Pick<IconProps, 'color' | 'size'>;
}>()({
  slots: {
    root: { self: 'flex-start', row: true, align: 'center', gap: 4, radius: 'xs' },
    label: { font: 'ui', fontWeight: '700' },
    glyph: { color: 'accentText', size: 12 },
  },
  variants: {
    /** Each tone is a tinted wash of its own hue at 16%: the `/NN` alpha
     * suffix, resolved at declaration time because no target can compute
     * color-mix() (old webOS cannot, React Native cannot). */
    tone: {
      '4K': {
        root: { bg: 'accentSoft' },
        label: { color: 'accentText' },
        glyph: { color: 'accentText' },
      },
      HDR: {
        root: { bg: 'hdr/16' },
        label: { color: 'hdr' },
        glyph: { color: 'hdr' },
      },
      'H.265': {
        root: { bg: 'h265/16' },
        label: { color: 'h265' },
        glyph: { color: 'h265' },
      },
      success: {
        root: { bg: 'success/16' },
        label: { color: 'success' },
        glyph: { color: 'success' },
      },
      info: {
        root: { bg: 'info/16' },
        label: { color: 'info' },
        glyph: { color: 'info' },
      },
      danger: {
        root: { bg: 'danger/16' },
        label: { color: 'danger' },
        glyph: { color: 'danger' },
      },
      warning: {
        root: { bg: 'accentSoft' },
        label: { color: 'accentText' },
        glyph: { color: 'accentText' },
      },
      neutral: {
        root: { bg: 'tint/8' },
        label: { color: 'text/85' },
        glyph: { color: 'text/85' },
      },
    },
    size: {
      sm: {
        root: { py: 4, px: 9 },
        label: { fontSize: textRoles.overline.size, letterSpacing: 0.44 },
        glyph: { size: 12 },
      },
      tv: {
        root: { py: 5, px: 11 },
        label: { fontSize: textRoles.footnoteTv.size, letterSpacing: 0.26 },
        glyph: { size: 23 },
      },
    },
    variant: {
      solid: {},
      outline: { root: { bg: 'transparent', border: 'borderStrong' } },
      ghost: { root: { bg: 'transparent' } },
    },
  },
  compound: [
    { when: { variant: 'outline', size: 'sm' }, style: { root: { py: 3, px: 8 } } },
    { when: { variant: 'outline', size: 'tv' }, style: { root: { py: 4, px: 10 } } },
  ],
  defaults: { tone: '4K', size: 'sm', variant: 'solid' },
});

/** Maps the catalogue's quality strings ("4K", "HDR", "H.265", ...) to a
 * tone. Anything unrecognised gets the amber treatment. */
function qualityTone(badge: string): BadgeTone {
  if (badge === 'HDR') {
    return 'HDR';
  }
  if (badge === 'H.265') {
    return 'H.265';
  }
  return '4K';
}

interface BadgeProps {
  tone?: BadgeTone;
  size?: Variant<typeof badgeVariants, 'size'>;
  /** `outline` and `ghost` drop the tone's wash and keep its ink. */
  variant?: Variant<typeof badgeVariants, 'variant'>;
  /** Leading glyph, in the tone's ink. */
  icon?: IconName;
  /** Busy: a spinner takes the leading glyph's place. */
  loading?: boolean;
  children?: ReactNode;
}

/** The small quality or status pill: 4K, HDR, H.265, FR, Disponible. Text only,
 *  never emoji. */
function Badge({
  tone = '4K',
  size = 'sm',
  variant = 'solid',
  icon,
  loading = false,
  children,
}: Readonly<BadgeProps>) {
  const badgeVariantsScoped = useSv(badgeVariants);

  // The catalogue can hand over a quality string the design never named;
  // anything unrecognised gets the neutral treatment.
  const known = badgeVariants.options.tone.includes(tone) ? tone : 'neutral';
  const s = badgeVariantsScoped({ tone: known, size, variant });
  return (
    <Box style={s.root}>
      <BadgeGlyph icon={icon} loading={loading} glyph={s.glyph} />
      <Text lines={1} style={s.label}>
        {children ?? tone}
      </Text>
    </Box>
  );
}

function BadgeGlyph({
  icon,
  loading,
  glyph,
}: Readonly<{ icon?: IconName; loading: boolean; glyph: Pick<IconProps, 'color' | 'size'> }>) {
  if (loading) {
    return <Spinner size={glyph.size} color={glyph.color} />;
  }
  return icon ? <Icon name={icon} thickness={2} {...glyph} /> : null;
}

export type { BadgeProps, BadgeTone };
export { Badge, badgeVariants, qualityTone };
