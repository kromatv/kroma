import { MathUtils, Vector3 } from 'three';
import type { Pointing } from '#site/lib/scene/pointing';
import { TIME } from '#site/lib/scene/time';

export const FIELD_OF_VIEW = 24;

/** What of a stage is in the picture, in metres. */
export interface Framing {
  /** From left to right, at least. */
  across: number;
  /** From the bottom to the top, at least. */
  tall: number;
  /** How high above the floor the middle of the picture is. */
  middle: number;
  /** How high the camera stands above that, for each metre that it is away. Defaults to 0.075. */
  above?: number;
  /** How far to the right the middle of the picture is. Defaults to 0. */
  aside?: number;
}

const WIDE_FROM = 1.25;

export type Shape = 'wide' | 'tall';

/** The same stage in a wide picture, and in the one of a phone. */
export interface Framings extends Readonly<Record<Shape, Framing>> {
  /** From where on a picture is wide, in widths for one height. Defaults to 1.25. */
  readonly wideFrom?: number;
}

export function shapeOf(aspect: number, wideFrom = WIDE_FROM): Shape {
  return aspect > wideFrom ? 'wide' : 'tall';
}

const FROM = new Vector3();
const AT = new Vector3();

/** From the front, a little above the floor. The camera goes around after the pointer, and never
 *  stands quite still. */
export function stageView(framings: Framings, aspect: number, pointing: Pointing) {
  const shape = shapeOf(aspect, framings.wideFrom);
  const { across, tall, middle, above = 0.075, aside = 0 } = framings[shape];
  const height = Math.max(tall, across / aspect);
  const away = height / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  const around = 0.075 * pointing.x + 0.02 * Math.sin(0.3 * TIME.value);
  AT.set(aside, middle, 0);
  FROM.set(aside + away * Math.sin(around), middle + away * (above + 0.02 * pointing.y), away);
  return { from: FROM, at: AT };
}
