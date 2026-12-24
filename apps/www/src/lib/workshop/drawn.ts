import { InstancedBufferGeometry, Mesh, type Object3D } from 'three';

/** How much of a Kromie was drawn. */
export interface Drawn {
  hairs: number;
  triangles: number;
}

function cornersOf(part: Object3D | undefined): number {
  return part instanceof Mesh ? part.geometry.drawRange.count : 0;
}

/** Tells how much of this Kromie is drawn, each time that it is not the same as before. The
 *  answer stops it. */
export function watchHairs(kromie: Object3D, onDrawn: (drawn: Drawn) => void): () => void {
  const hairs = kromie.getObjectByName('hairs');
  if (!(hairs instanceof Mesh && hairs.geometry instanceof InstancedBufferGeometry)) {
    return () => undefined;
  }
  const { geometry } = hairs;
  const body = ['fur', 'face'].map((name) => kromie.getObjectByName(name));
  let before: number | undefined;
  hairs.onAfterRender = () => {
    const corners = body.reduce(
      (sum, part) => sum + cornersOf(part),
      geometry.instanceCount * geometry.drawRange.count,
    );
    const triangles = corners / 3;
    if (triangles !== before) {
      before = triangles;
      onDrawn({ hairs: geometry.instanceCount, triangles });
    }
  };
  return () => {
    hairs.onAfterRender = () => undefined;
  };
}
