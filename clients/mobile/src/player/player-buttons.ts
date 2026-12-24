import type { IconButtonProps } from '@kromatv/ui/kit';

/** The buttons of a bar that stands on the page, not over a picture: a bare
 *  glyph with a 44 pt target. */
export const HEADER_BUTTON = {
  variant: 'ghost',
  diameter: 44,
  glyph: 21,
} as const satisfies IconButtonProps;

/** The buttons that stand over the picture: a glass disc, legible on any film. */
export const PICTURE_BUTTON = {
  variant: 'glass',
  diameter: 44,
  glyph: 21,
} as const satisfies IconButtonProps;
