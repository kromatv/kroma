import { KROMA_KR_PATH, KROMA_LOCKUP, KROMA_MA_PATH } from '@kromatv/ui/lockup';
import { type BufferGeometry, ExtrudeGeometry, type Shape } from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Metres in one unit of the lockup, whose ring is 100 units wide. */
const UNIT = 0.0063;

const BASELINE = 90.2;

/** Where the middle of the ring is in the lockup. */
const RING = KROMA_LOCKUP.krWidth + KROMA_LOCKUP.gapLeft + KROMA_LOCKUP.height / 2;

const BEVEL = 3.2;
const DEEP = 34;

const SMOOTH = Math.PI / 5;

const CUT = {
  depth: DEEP - 2 * BEVEL,
  bevelThickness: BEVEL,
  bevelSize: BEVEL,
  bevelOffset: -BEVEL,
  bevelSegments: 6,
  curveSegments: 14,
};

export interface Letter {
  geometry: BufferGeometry;
  /** Metres from the middle of the ring to the middle of the letter. */
  across: number;
}

function shapesOf(path: string): Shape[] {
  const { paths } = new SVGLoader().parse(`<svg><path d="${path}"/></svg>`);
  return paths.flatMap((drawn) => drawn.toShapes());
}

/** Round edges and flat faces. A face is cut into long triangles, on which a normal that leans
 *  shows as a streak. */
function smoothed(cut: ExtrudeGeometry): BufferGeometry {
  const letter = toCreasedNormals(cut, SMOOTH);
  const [faces] = cut.groups;
  const normal = letter.getAttribute('normal');
  for (let index = 0; index < (faces?.count ?? 0); index += 1) {
    normal.setXYZ(index, 0, 0, Math.sign(normal.getZ(index)));
  }
  return letter;
}

function solid(shape: Shape): Letter {
  const cut = new ExtrudeGeometry(shape, CUT);
  cut
    .translate(0, -BASELINE, -DEEP / 2 + BEVEL)
    .rotateX(Math.PI)
    .scale(UNIT, UNIT, UNIT);
  cut.computeBoundingBox();
  const middle = cut.boundingBox ? (cut.boundingBox.min.x + cut.boundingBox.max.x) / 2 : 0;
  cut.translate(-middle, 0, 0);
  return { geometry: smoothed(cut), across: middle - RING * UNIT };
}

/** The K, the R, the M and the A of the logo, cut out of something thick. Each stands on the
 *  ground, round its own middle. */
export function lettersOfTheLogo(): Letter[] {
  return [KROMA_KR_PATH, KROMA_MA_PATH].flatMap(shapesOf).map(solid);
}
