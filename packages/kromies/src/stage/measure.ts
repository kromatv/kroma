import { Shadow } from '../skin/shadow';
import { Box3, Mesh, type Object3D, SkinnedMesh, Vector3 } from 'three';

/** A resting Kromie on its own. The box of its mesh follows its bones a frame late. */
const KROMIE = new Box3(new Vector3(-0.39, 0, -0.12), new Vector3(0.39, 0.63, 0.15));

function measureInto(box: Box3, part: Object3D): void {
  if (part.userData.floats) {
    return;
  }
  if (part instanceof SkinnedMesh) {
    box.union(KROMIE.clone().applyMatrix4(part.matrixWorld));
  } else if (part instanceof Mesh && !(part instanceof Shadow)) {
    box.union(new Box3().setFromObject(part));
  }
  for (const child of part.children) {
    measureInto(box, child);
  }
}

/** The room that everything on a stage takes, but for what only floats by. */
export function measure(cast: Object3D): Box3 {
  const box = new Box3();
  cast.updateMatrixWorld(true);
  measureInto(box, cast);
  return box;
}
