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
      glass: {
        root: {
          bg: 'tint/12',
          border: 'tint/20',
          ':hover': { bg: 'tint/18' },
          ':press': { bg: 'tint/22' },
        },
      },
      ghost: {
        root: {
          bg: 'transparent',
          ':hover': { bg: 'tint/6' },
          ':focus': { bg: 'tint/6' },
          ':press': { bg: 'tint/8' },
        },
      },
      primary: {
        root: { bg: 'accent', ':hover': { bg: 'accentHover' }, ':press': { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
      danger: {
        root: {
          bg: 'danger/10',
          border: 'danger/25',
          ':hover': { bg: 'danger/20' },
          ':press': { bg: 'danger/26' },
        },
        icon: { color: 'danger' },
      },
      scrim: {
        root: {
          bg: 'bg/55',
          border: 'tint/12',
          ':hover': { bg: 'surface3/60' },
          ':press': { bg: 'playerRaised/65' },
        },
      },
    },
    active: {
      true: {
        root: {
          bg: 'accentSoft',
          borderColor: 'accentWash/45',
          ':hover': { bg: 'accentSoftHover' },
          ':focus': { borderColor: 'transparent' },
        },
        icon: { color: 'accentText' },
      },
    },
    focusFill: {
      true: {
        root: { ':focus': { bg: 'accent', border: 'accent' } },
        icon: { ':focus': { color: 'accentInk' } },
      },
    },
  },
  compound: [
    {
      /** Solid, because a 16% tint reads as nothing against a bright poster. */
      when: { variant: 'scrim', active: true },
      style: {
        root: { bg: 'accent', borderColor: 'accent', ':hover': { bg: 'accentHover' } },
        icon: { color: 'accentInk' },
      },
    },
  ],
  defaults: { variant: 'glass', active: false, focusFill: false },
});

/** How the button is filled. */
export type IconButtonVariant = Variant<typeof iconButtonVariants, 'variant'>;
