import { ExtrudeGeometry, MathUtils, Shape, Vector2 } from 'three';

const POINTS = 48;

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

/** Turns the sides and their round edges the way of the real tile, which has no corners. */
function smooth(tile: ExtrudeGeometry): void {
  const position = tile.getAttribute('position');
  const normal = tile.getAttribute('normal');
  const away = new Vector2();
  for (let index = 0; index < position.count; index += 1) {
    if (Math.abs(normal.getZ(index)) < 0.99) {
      const [x, y, z] = [position.getX(index), position.getY(index), position.getZ(index)];
      const up = MathUtils.clamp((Math.abs(z) - THICK / 2 + BEVEL) / BEVEL, 0, 1);
      away.set(
        Math.sign(x) * Math.abs(x) ** (SQUARE - 1),
        Math.sign(y) * Math.abs(y) ** (SQUARE - 1),
      );
      away.setLength(Math.sqrt(1 - up * up));
      normal.setXYZ(index, away.x, away.y, Math.sign(z) * up);
    }
  }
}

/** The icon of an app as a thing to hold, `wide` metres wide, round its own middle. The picture is
 *  on both faces, and its edge goes on over the sides. */
export function tileOf(wide: number): ExtrudeGeometry {
  const tile = new ExtrudeGeometry(outline(wide / 2 - BEVEL), {
    depth: THICK - 2 * BEVEL,
    bevelThickness: BEVEL,
    bevelSize: BEVEL,
    bevelSegments: 2,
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
  smooth(tile);
  return tile;
}
