import { MathUtils, Vector3 } from 'three';
import type { Pointing } from '#site/lib/scene/pointing';
import { TIME } from '#site/lib/scene/time';

export const FIELD_OF_VIEW = 26;

/** What of the wall is in the picture. */
export interface Frame {
  /** Metres from its left to its right on a phone, and on a computer. */
  narrow: number;
  roomy: number;
  /** Metres from the middle of the wall to the right. */
  across: number;
  /** How far under the middle of the wall the picture has its own middle, in shares of its
   *  height. */
  under: number;
}

/** The middle of the name is not the middle of its ring: M and A are wider than K and R. The words
 *  are under it. */
export const SIGN: Frame = { narrow: 5.4, roomy: 8.4, across: 0.197, under: 0.1 };

export const TELEVISION: Frame = { narrow: 2.9, roomy: 3.7, across: 0, under: 0 };

const PHONE = 0.6;
const COMPUTER = 1.6;

const FROM = new Vector3();
const AT = new Vector3();

function heightOf({ narrow, roomy }: Frame, aspect: number): number {
  if (aspect >= COMPUTER) {
    return roomy / COMPUTER;
  }
  return MathUtils.lerp(narrow, roomy, MathUtils.smoothstep(aspect, PHONE, COMPUTER)) / aspect;
}

/** Straight before the wall. The camera leans after the pointer, and never stands quite still. */
export function wallView(frame: Frame, aspect: number, pointing: Pointing) {
  const tall = heightOf(frame, aspect);
  const away = tall / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  const lean = 0.09 * pointing.x + 0.03 * Math.sin(0.35 * TIME.value);
  AT.set(frame.across, -frame.under * tall, 0);
  FROM.set(AT.x + away * lean, AT.y + 0.04 * away * pointing.y, away);
  return { from: FROM, at: AT };
}
