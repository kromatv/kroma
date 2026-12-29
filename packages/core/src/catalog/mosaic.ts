/** A tile's place in a mosaic, in shares of the mosaic's width and height. */
export interface MosaicPlace {
  start: number;
  top: number;
  width: number;
  height: number;
}

const place = ([start, top, width, height]: readonly [
  number,
  number,
  number,
  number,
]): MosaicPlace => ({
  start,
  top,
  width,
  height,
});

const BIG = 0.58;
const REST = 1 - BIG;

const FEW: readonly (readonly MosaicPlace[])[] = [
  [],
  [place([0, 0, 1, 1])],
  [place([0, 0, BIG, 1]), place([BIG, 0, REST, 1])],
  [place([0, 0, BIG, 1]), place([BIG, 0, REST, 0.5]), place([BIG, 0.5, REST, 0.5])],
  [
    place([0, 0, BIG, 1]),
    place([BIG, 0, REST, 0.5]),
    place([BIG, 0.5, REST / 2, 0.5]),
    place([BIG + REST / 2, 0.5, REST / 2, 0.5]),
  ],
];

/** Which mosaic is laid: `tall` on a phone, `spread` where pictures fit side by side. */
export type MosaicLook = 'tall' | 'spread';

const FULL: Record<MosaicLook, readonly MosaicPlace[]> = {
  tall: [
    place([0, 0, 0.5, 0.64]),
    place([0.5, 0, 0.5, 0.32]),
    place([0.5, 0.32, 0.5, 0.32]),
    place([0, 0.64, 1, 0.36]),
  ],
  spread: [
    place([0, 0, 0.33, 1]),
    place([0.33, 0, 0.45, 0.6]),
    place([0.33, 0.6, 0.225, 0.4]),
    place([0.555, 0.6, 0.225, 0.4]),
    place([0.78, 0, 0.22, 1]),
  ],
};

const HEIGHT_PER_WIDTH: Record<MosaicLook, number> = { tall: 1.18, spread: 0.4 };

/** How tall a mosaic of `look` is, `width` across. */
export const mosaicHeight = (look: MosaicLook, width: number): number =>
  Math.round(width * HEIGHT_PER_WIDTH[look]);

/** Where each of `count` titles goes. A look with fewer than it holds is laid around its first. */
export function mosaicPlaces(look: MosaicLook, count: number): readonly MosaicPlace[] {
  const full = FULL[look];
  return count < full.length ? (FEW[count] ?? full) : full;
}

/** How many titles a full mosaic of `look` holds. */
export const mosaicSize = (look: MosaicLook): number => FULL[look].length;
