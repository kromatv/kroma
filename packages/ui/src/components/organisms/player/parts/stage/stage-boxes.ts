import type { ViewStyle } from 'react-native';
import type { StageCard, StageRect } from '../../lib/stage-card';
import type { SurfaceShrink } from '../../lib/surface-shrink';

/** How the picture is held on the settings card, null while it fills the stage. */
export type CardHold = SurfaceShrink | null;

export interface StageBoxes {
  picture: ViewStyle;
  /** Where the captions and the spinner sit. */
  content: ViewStyle;
}

const pct = (fraction: number): `${number}%` => `${fraction * 100}%`;

/** A box given as fractions of the stage, in percentages of it. */
export function boxAt({ x, y, width, height }: StageRect) {
  return { start: pct(x), top: pct(y), width: pct(width), height: pct(height) };
}

const clipped = (rect: StageRect): ViewStyle => ({
  position: 'absolute',
  overflow: 'hidden',
  ...boxAt(rect),
});

/** The card as a stage rectangle: where a hardware plane is asked to go. */
export function cardRect({ rect }: StageCard): StageRect {
  return { x: rect.x, y: rect.y, width: rect.w, height: rect.h };
}

/** Where the picture sits, and where its captions and spinner sit with it.
 * `whole` is the box of the full stage. */
export function stageBoxes(card: StageCard, hold: CardHold, whole: ViewStyle): StageBoxes {
  const picture = card.picture ? clipped(card.picture) : whole;
  // The picture's box moves to the card, because a shell measures it to place the hardware plane.
  if (hold === 'plane') {
    const onCard = {
      transformOrigin: `${pct(card.origin)} 50%`,
      transform: [{ scale: card.scale }],
    };
    return { picture: clipped(cardRect(card)), content: { ...picture, ...onCard } };
  }
  // Captions follow the picture: on the stage's edge they would leave the card of a letterboxed
  // film.
  return { picture, content: hold ? picture : whole };
}
