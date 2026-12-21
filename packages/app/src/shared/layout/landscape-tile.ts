import type { ReactNode } from 'react';
import type { HeldTitle, PlayTarget, TitleTarget } from '#app/shared/platform/app-platform';

/** A landscape tile: `progress` is 0..1; `over` is laid on the art and places
 *  itself there; `target` links it to a title, `play` to the player, and `held`
 *  is what its long press offers quick actions on. */
export interface LandscapeTile {
  key: string;
  title: string;
  detail?: string | null;
  art: string | null;
  progress?: number | null;
  over?: ReactNode;
  onPress: () => void;
  target?: TitleTarget;
  play?: PlayTarget;
  held: HeldTitle;
}

/** How wide a landscape tile, and the art it asks for, is drawn in a page `pageWidth` wide. */
export function landscapeWidth(pageWidth: number): number {
  return Math.min(300, pageWidth * 0.55);
}
