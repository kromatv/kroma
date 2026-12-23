import { Shadow } from '../skin/shadow';
import { Box3, Mesh, type Object3D, SkinnedMesh, Vector3 } from 'three';

/** A resting Kromie on its own. The box of its mesh follows its bones a frame late. */
const KROMIE = new Box3(new Vector3(-0.39, 0, -0.12), new Vector3(0.39, 0.63, 0.15));

/** The room that everything on a stage takes. */
export function measure(cast: Object3D): Box3 {
  const box = new Box3();
  const one = new Box3();
  cast.updateMatrixWorld(true);
  cast.traverse((part) => {
    if (part instanceof SkinnedMesh) {
      box.union(one.copy(KROMIE).applyMatrix4(part.matrixWorld));
    } else if (part instanceof Mesh && !(part instanceof Shadow)) {
      box.expandByObject(part);
    }
  });
  return box;
}
