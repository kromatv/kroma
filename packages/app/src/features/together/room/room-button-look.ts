import type { IconButtonProps } from '@kromatv/ui/kit';

/** How a room's buttons are drawn, so they match the others of the bar they
 *  stand in. A 44 pt glass disc without one. */
export type RoomButtonLook = Pick<IconButtonProps, 'variant' | 'diameter' | 'glyph'>;
