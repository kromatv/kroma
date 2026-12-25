import { type StyleDecl, svFor, type Variant } from '#ui/core';
import { typeSpec as textRoles } from '#ui/core/tokens';

const LINE = Math.round(textRoles.body.size * textRoles.body.ratio);

/** A bubble's whole design: its surface and the words set on it. */
const bubbleVariants = svFor<{ root: StyleDecl; text: StyleDecl }>()({
  slots: {
    root: { gap: 8, px: 14, py: 10, radius: 'xl' },
    text: { font: 'ui', fontSize: textRoles.body.size, lineHeight: LINE },
  },
  variants: {
    variant: {
      primary: {
        root: { bg: 'accent', ':hover': { bg: 'accentHover' }, ':press': { bg: 'accentPress' } },
        text: { color: 'accentInk' },
      },
      secondary: {
        root: { bg: 'surface3', ':hover': { bg: 'tint/14' } },
        text: { color: 'text' },
      },
      muted: {
        root: { bg: 'surface2', ':hover': { bg: 'surface3' } },
        text: { color: 'text' },
      },
      tinted: {
        root: { bg: 'accentSoft', ':hover': { bg: 'accentSoftHover' } },
        text: { color: 'text' },
      },
      outline: {
        root: { bg: 'transparent', border: 'border', ':hover': { bg: 'tint/6' } },
        text: { color: 'text' },
      },
      ghost: {
        root: { px: 0, py: 0 },
        text: { color: 'text' },
      },
      danger: {
        root: { bg: 'danger/16', ':hover': { bg: 'danger/25' } },
        text: { color: 'danger' },
      },
    },
  },
  defaults: { variant: 'primary' },
});

type BubbleVariant = Variant<typeof bubbleVariants, 'variant'>;

export type { BubbleVariant };
export { bubbleVariants };
