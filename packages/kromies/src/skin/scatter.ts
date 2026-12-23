import { type BufferGeometry, Triangle } from 'three';

/** A point of a surface: its three corners, and how much of each. */
export interface Spot {
  corners: [number, number, number];
  shares: [number, number, number];
}

type WantedAt = (corner: number) => number;

const FACE = new Triangle();

function facesOf(body: BufferGeometry, wantedAt: WantedAt) {
  const { index, attributes } = body;
  const count = (index?.count ?? attributes.position?.count ?? 0) / 3;
  const cornerOf = (at: number) => index?.getX(at) ?? at;
  let total = 0;
  return Array.from({ length: count }, (_, face) => {
    const corners: Spot['corners'] = [
      cornerOf(3 * face),
      cornerOf(3 * face + 1),
      cornerOf(3 * face + 2),
    ];
    FACE.setFromAttributeAndIndices(body.getAttribute('position'), ...corners);
    const wanted = corners.reduce((sum, corner) => sum + wantedAt(corner), 0) / 3;
    total += wanted * FACE.getArea();
    return { corners, upTo: total };
  });
}

/** `count` points spread evenly over a body, more of them where they are wanted more. */
export function scatter(
  body: BufferGeometry,
  count: number,
  { next, wantedAt }: { next: () => number; wantedAt: WantedAt },
): Spot[] {
  const faces = facesOf(body, wantedAt);
  const total = faces.at(-1)?.upTo ?? 0;
  let face = 0;
  return Array.from({ length: count }, (_, index) => {
    const at = ((index + next()) / count) * total;
    while (face < faces.length - 1 && (faces[face]?.upTo ?? 0) < at) {
      face += 1;
    }
    const far = Math.sqrt(next());
    const turn = next();
    const corners = faces[face]?.corners ?? [0, 0, 0];
    return { corners, shares: [1 - far, far * (1 - turn), far * turn] };
  });
}
