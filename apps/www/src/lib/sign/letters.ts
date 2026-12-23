import { KROMA_KR_PATH, KROMA_LOCKUP, KROMA_MA_PATH } from '@kromatv/ui/lockup';
import { type BufferGeometry, ExtrudeGeometry, type Shape } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Metres in one unit of the lockup, whose ring is 100 units wide. */
const UNIT = 0.01;

/** Where the middle of the ring is in the lockup. */
const RING = {
  x: KROMA_LOCKUP.krWidth + KROMA_LOCKUP.gapLeft + KROMA_LOCKUP.height / 2,
  y: KROMA_LOCKUP.height / 2,
};

const BEVEL = 1.1;

const CUT = {
  depth: 9,
  bevelThickness: BEVEL,
  bevelSize: BEVEL,
  bevelOffset: -BEVEL,
  bevelSegments: 5,
  curveSegments: 28,
};

const SMOOTH = Math.PI / 6;

function shapesOf(path: string): Shape[] {
  const { paths } = new SVGLoader().parse(`<svg><path d="${path}"/></svg>`);
  return paths.flatMap((drawn) => drawn.toShapes());
}

/** Round edges and flat faces. A face is cut into long triangles, on which a normal that leans
 *  shows as a streak. */
function smoothed(cut: BufferGeometry): BufferGeometry {
  const letter = toCreasedNormals(cut, SMOOTH);
  const [faces] = letter.groups;
  const normal = letter.getAttribute('normal');
  for (let index = 0; index < (faces?.count ?? 0); index += 1) {
    normal.setXYZ(index, 0, 0, Math.sign(normal.getZ(index)));
  }
  return letter;
}

function solid(shape: Shape): BufferGeometry {
  const cut = new ExtrudeGeometry(shape, CUT)
    .translate(-RING.x, -RING.y, BEVEL)
    .rotateX(Math.PI)
    .scale(UNIT, UNIT, UNIT);
  return smoothed(cut);
}

/** The K, the R, the M and the A of the logo, in their places around the middle of the ring. The
 *  first material of each is for its face, and the second for its edge. */
export function lettersOfTheLogo(): BufferGeometry[] {
  return [KROMA_KR_PATH, KROMA_MA_PATH].flatMap(shapesOf).map(solid);
}
