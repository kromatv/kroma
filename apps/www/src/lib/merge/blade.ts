import { BufferGeometry, Float32BufferAttribute } from 'three';

const INNER = 0.17;
const OUTER = 0.5;
const THICK = 0.075;

/** Half of the space between two blades, in metres. */
const GAP = 0.003;

const TURN = Math.PI / 3;
const AROUND = 64;
const ACROSS = 40;

/** How square the edge of the ring is: 1 is a half circle, 0 a box. */
const SQUARE = 0.42;

/** From the hole to the rim, over the front: how far from the middle, and how thick there. */
function profile(share: number) {
  const angle = Math.PI * share;
  const out = Math.sign(Math.cos(angle)) * Math.abs(Math.cos(angle)) ** SQUARE;
  return {
    radius: (INNER + OUTER) / 2 - (out * (OUTER - INNER)) / 2,
    height: THICK * Math.sin(angle) ** SQUARE,
  };
}

function pointsOf(blade: number): number[] {
  const points: number[] = [];
  for (let around = 0; around <= AROUND; around += 1) {
    for (let across = 0; across <= ACROSS; across += 1) {
      const { radius, height } = profile(across / ACROSS);
      const gap = GAP / radius;
      const angle = blade * TURN + gap + ((TURN - 2 * gap) * around) / AROUND;
      points.push(radius * Math.sin(angle), radius * Math.cos(angle), height);
    }
  }
  return points;
}

function facesOf(): number[] {
  const faces: number[] = [];
  for (let around = 0; around < AROUND; around += 1) {
    for (let across = 0; across < ACROSS; across += 1) {
      const here = around * (ACROSS + 1) + across;
      const next = here + ACROSS + 1;
      faces.push(here, next, here + 1, next, next + 1, here + 1);
    }
  }
  return faces;
}

/** One of the six colours of the ring of KROMA, as polished glass. The first goes from the top to
 *  the right. */
export function bladeOfTheRing(blade: number): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pointsOf(blade), 3));
  geometry.setIndex(facesOf());
  geometry.computeVertexNormals();
  return geometry;
}
