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
      /** The strong bubble, usually for what the reader wrote. */
      primary: {
        root: { bg: 'accent', ':hover': { bg: 'accentHover' }, ':press': { bg: 'accentPress' } },
        text: { color: 'accentInk' },
      },
      /** The neutral bubble for the conversation itself. */
      secondary: {
        root: { bg: 'surface3', ':hover': { bg: 'tint/14' } },
        text: { color: 'text' },
      },
      /** A quieter neutral, for supporting content. */
      muted: {
        root: { bg: 'surface2', ':hover': { bg: 'surface3' } },
        text: { color: 'text' },
      },
      /** A soft wash of the accent. */
      tinted: {
        root: { bg: 'accentSoft', ':hover': { bg: 'accentSoftHover' } },
        text: { color: 'text' },
      },
      /** An edge and no fill, for secondary or rich content. */
      outline: {
        root: { bg: 'transparent', border: 'border', ':hover': { bg: 'tint/6' } },
        text: { color: 'text' },
      },
      /** No frame at all, the full width of the row: an assistant's reply. */
      ghost: {
        root: { px: 0, py: 0 },
        text: { color: 'text' },
      },
      /** A failed action or an error. */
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
