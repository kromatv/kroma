import { ExtrudeGeometry, Shape, Vector2 } from 'three';

const POINTS = 96;

/** How square the tile is: 2 is a disc, and more has straighter sides. */
const SQUARE = 5;

const THICK = 0.045;
const BEVEL = 0.013;

function rounded(value: number): number {
  return Math.sign(value) * Math.abs(value) ** (2 / SQUARE);
}

function outline(half: number): Shape {
  const points = Array.from({ length: POINTS }, (_, index) => {
    const angle = (2 * Math.PI * index) / POINTS;
    return new Vector2(half * rounded(Math.cos(angle)), half * rounded(Math.sin(angle)));
  });
  return new Shape(points);
}

/** The icon of an app as a thing to hold, `wide` metres wide, round its own middle. The picture is
 *  on both faces, and its edge goes on over the sides. */
export function tileOf(wide: number): ExtrudeGeometry {
  const tile = new ExtrudeGeometry(outline(wide / 2 - BEVEL), {
    depth: THICK - 2 * BEVEL,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 4,
    steps: 1,
  });
  tile.translate(0, 0, BEVEL - THICK / 2);
  const position = tile.getAttribute('position');
  const normal = tile.getAttribute('normal');
  const uv = tile.getAttribute('uv');
  for (let index = 0; index < position.count; index += 1) {
    const side = normal.getZ(index) < -0.5 ? -1 : 1;
    uv.setXY(index, 0.5 + (side * position.getX(index)) / wide, 0.5 + position.getY(index) / wide);
  }
  return tile;
}
