import { MathUtils, Vector3 } from 'three';

/** Degrees. Far away and narrow, so that the house stays upright. */
export const FIELD_OF_VIEW = 17;

/** Under this width for its height, the bench comes in front of the house. */
const TALL_UNDER = 1.2;

export type Shape = 'wide' | 'tall';

interface Frame {
  at: readonly [number, number, number];
  wide: number;
  tall: number;
}

const FRAMES: Record<Shape, Frame> = {
  wide: { at: [1.75, 2.95, 0], wide: 14.6, tall: 8.7 },
  tall: { at: [0.42, 1.3, 0], wide: 9.8, tall: 12 },
};

/** Where the reader stands without having moved: a little to the left, a little above. */
const FROM = { yaw: -7, pitch: 5 } as const;

/** Degrees to the right and up, from where the reader stands at first. */
export interface Look {
  yaw: number;
  pitch: number;
}

/** How wide a picture of the house is for its height, with nothing left around it. */
export function aspectOf(shape: Shape): number {
  return FRAMES[shape].wide / FRAMES[shape].tall;
}

export function shapeOf(aspect: number): Shape {
  return aspect < TALL_UNDER ? 'tall' : 'wide';
}

/** Where the camera stands, and what it looks at, in a picture this wide for its height. */
export function viewOf(aspect: number, { yaw, pitch }: Look): { from: Vector3; at: Vector3 } {
  const { at, wide, tall } = FRAMES[shapeOf(aspect)];
  const away = Math.max(tall, wide / aspect) / 2 / Math.tan(MathUtils.degToRad(FIELD_OF_VIEW) / 2);
  const middle = new Vector3(...at);
  const from = new Vector3()
    .setFromSphericalCoords(
      away,
      MathUtils.degToRad(90 - FROM.pitch - pitch),
      MathUtils.degToRad(FROM.yaw + yaw),
    )
    .add(middle);
  return { from, at: middle };
}
