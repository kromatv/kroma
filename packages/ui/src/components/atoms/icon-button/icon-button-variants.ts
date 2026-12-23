import type { IconProps } from '#ui/components/atoms/icon';
import { type StyleDecl, svFor, type Variant } from '#ui/core';

/**
 * The whole design, including every state it can be in.
 *
 * The hover fill is one step short of the press fill throughout, so hover ->
 * press reads as a single escalation; on a page with no focus scope, hover is
 * the only feedback a cursor gets. Because both live in the option they belong
 * to, a variant cannot be given a rest fill and forgotten in the state tables.
 */
export const iconButtonVariants = svFor<{ root: StyleDecl; icon: Pick<IconProps, 'color'> }>()({
  slots: {
    root: { center: true, radius: 'pill' },
    icon: { color: 'text' },
  },
  variants: {
    variant: {
      /** Translucent fill with a hairline border: the default over artwork. */
      glass: {
        root: {
          bg: 'tint/12',
          border: 'tint/20',
          _hover: { bg: 'tint/18' },
          _press: { bg: 'tint/22' },
        },
      },
      ghost: {
        root: {
          bg: 'transparent',
          _hover: { bg: 'tint/6' },
          _focus: { bg: 'tint/6' },
          _press: { bg: 'tint/8' },
        },
      },
      primary: {
        root: { bg: 'accent', _hover: { bg: 'accentHover' }, _press: { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
      /** The destructive control (a row's delete): a red-tinted wash that
       *  deepens as it is pressed. */
      danger: {
        root: {
          bg: 'danger/10',
          border: 'danger/25',
          _hover: { bg: 'danger/20' },
          _press: { bg: 'danger/26' },
        },
        icon: { color: 'danger' },
      },
      /** A dark wash instead of a light one: the control that floats OVER
       *  artwork it must not brighten (a back button on a detail hero, the
       *  skip-intro corner of the player). */
      scrim: {
        root: {
          bg: 'bg/55',
          border: 'tint/12',
          _hover: { bg: 'surface3/60' },
          _press: { bg: 'playerRaised/65' },
        },
      },
    },
    /** The pressed state of a toggle: the same recipe as
     *  <Button variant="outline" active>. */
    active: {
      true: {
        root: { bg: 'accentSoft', borderColor: 'accentWash/45', _hover: { bg: 'accentSoftHover' } },
        icon: { color: 'accentText' },
      },
    },
    /** The 10-foot treatment for a bare corner control (a back button) whose
     *  focus has to read from three metres: fills solid accent and flips the
     *  glyph to ink. */
    focusFill: {
      true: {
        root: { _focus: { bg: 'accent', border: 'accent' } },
        icon: { _focus: { color: 'accentInk' } },
      },
    },
  },
  compound: [
    {
      /** A toggle over artwork fills SOLID rather than taking the soft wash the
       *  other surfaces use: a 16% tint reads as nothing against a bright
       *  poster. */
      when: { variant: 'scrim', active: true },
      style: {
        root: { bg: 'accent', borderColor: 'accent', _hover: { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
    },
  ],
  defaults: { variant: 'glass', active: false, focusFill: false },
});

/** How the button is filled. */
export type IconButtonVariant = Variant<typeof iconButtonVariants, 'variant'>;
