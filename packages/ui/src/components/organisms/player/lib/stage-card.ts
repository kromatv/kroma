// Where the picture sits on the stage, and where it goes once the settings panel
// takes half of it.
//
// Every number here is a FRACTION of the stage, never a pixel, and that is
// load-bearing: a television shell lays its chrome out at 1920x1080 and then
// CSS-scales the whole canvas onto the screen, so `onLayout` hands back the
// SCALED size while a style written back is read at layout size. Fractions
// cancel that scale out. It is also why the shrink is a scale about a computed
// origin rather than a translate: a transform origin takes a percentage on both
// platforms, a translate does not.

import type { PlaneRect } from '../types';
import { CARD_MARGIN, MIN_CARD_SCALE, panelGeometry } from './metrics';

/** A rectangle on the stage, as fractions of the stage's own width and height. */
export interface StageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StageCard {
  /** The picture's box on the un-shrunken stage, or null while the stage is
   *  unmeasured or the media has not declared its shape - the surface fills the
   *  stage then, which is what the shrink assumed before aspects were known. */
  picture: StageRect | null;
  scale: number;
  /** The horizontal transform origin, as a fraction of the stage width, that
   *  makes `scale` land the picture on the card. The vertical origin is always
   *  the middle: the picture is centred there, and the card is too. */
  origin: number;
  /** The same landing expressed for a scale about the DEFAULT origin: how far
   *  to move the stage sideways afterwards, as a fraction of its width. What
   *  Android uses, because a `transformOrigin` blanks a transformed view there. */
  shift: number;
  /** The same card as viewport fractions, for a native plane that cannot be
   *  transformed and is moved with `setPlaneRect` instead. */
  rect: PlaneRect;
}

const FULL: StageRect = { x: 0, y: 0, width: 1, height: 1 };

const UNMEASURED_SCALE = 0.5;

function pictureRect(width: number, height: number, aspect?: number): StageRect | null {
  if (aspect == null || !Number.isFinite(aspect) || Math.min(aspect, width, height) <= 0) {
    return null;
  }
  const w = Math.min(1, (height * aspect) / width);
  const h = Math.min(1, width / aspect / height);
  return { x: (1 - w) / 2, y: (1 - h) / 2, width: w, height: h };
}

const freeBesidePanel = (width: number) =>
  width > 0 ? (width - panelGeometry(width).width) / width : 0;

const marginOf = (side: number) => (side > 0 ? (CARD_MARGIN * 2) / side : 0);

// Never past the fraction panelGeometry already calls too small to shrink to:
// a stage barely deeper than its own margins would otherwise scale to nothing.
const fit = (slot: number, side: number) => Math.max(slot / side, MIN_CARD_SCALE);

// The picture's middle is the stage's, so scaling about O puts it at
// O + (0.5 - O) * scale: solved for the O that lands it on the card's middle.
// `scale` never reaches 1, since the card always keeps its margins.
function landing(box: StageRect, scale: number, cardMiddle: number) {
  const w = box.width * scale;
  const h = box.height * scale;
  return {
    origin: (cardMiddle - scale / 2) / (1 - scale),
    shift: cardMiddle - 0.5,
    rect: { x: cardMiddle - w / 2, y: (1 - h) / 2, w, h },
  };
}

/** The picture on a `width` x `height` stage, and the card it shrinks into
 * beside the settings panel. `aspect` is the picture's display ratio (w/h); with
 * none the picture is the whole stage, which is what the shrink used to assume.
 * The two sizes are only ever read as a ratio, so their unit does not matter. */
export function stageCard(width: number, height: number, aspect?: number): StageCard {
  const picture = pictureRect(width, height, aspect);
  const box = picture ?? FULL;
  const free = freeBesidePanel(width);
  const scale =
    free > 0
      ? Math.min(fit(free - marginOf(width), box.width), fit(1 - marginOf(height), box.height))
      : UNMEASURED_SCALE;
  return { picture, scale, ...landing(box, scale, free / 2) };
}
