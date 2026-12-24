import { InstancedBufferGeometry, Mesh, type Object3D } from 'three';

/** Triangles of a Kromie without its fur. */
const BODY = 17_592;

/** How much of a Kromie was drawn. */
export interface Drawn {
  hairs: number;
  triangles: number;
}

/** Tells how much of this Kromie is drawn, each time that it is not the same as before. The
 *  answer stops it. */
export function watchHairs(kromie: Object3D, onDrawn: (drawn: Drawn) => void): () => void {
  const hairs = kromie.getObjectByName('hairs');
  if (!(hairs instanceof Mesh && hairs.geometry instanceof InstancedBufferGeometry)) {
    return () => undefined;
  }
  const { geometry } = hairs;
  let before: number | undefined;
  hairs.onAfterRender = () => {
    const triangles = BODY + (geometry.instanceCount * geometry.drawRange.count) / 3;
    if (triangles !== before) {
      before = triangles;
      onDrawn({ hairs: geometry.instanceCount, triangles });
    }
  };
  return () => {
    hairs.onAfterRender = () => undefined;
  };
}
