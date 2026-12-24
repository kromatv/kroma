import type { IconButtonProps } from '@kromatv/ui/kit';

/** The buttons of a bar that stands on the page, not over a picture: a bare
 *  glyph with a 44 pt target. */
export const HEADER_BUTTON = {
  variant: 'ghost',
  diameter: 44,
  glyph: 21,
} as const satisfies IconButtonProps;
