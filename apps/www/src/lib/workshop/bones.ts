import {
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';

const UP = new Vector3(0, 1, 0);

/** Drawn last, so that nothing of the body hides them. */
const LAST = 10;

/** One metre long, with four sides: widest near its joint, and a point at its end. */
const SHAPE = new LatheGeometry([new Vector2(0, 0), new Vector2(0.13, 0.18), new Vector2(0, 1)], 4);
const JOINT = new SphereGeometry(0.011, 16, 12);

function inFront(color: string): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    flatShading: true,
    depthTest: false,
    transparent: true,
  });
}

const IVORY = inFront('#a99f8e');
const AMBER = inFront('#e8921c');

function drawn(tip: Vector3): Group {
  const bone = new Mesh(SHAPE, IVORY);
  bone.scale.setScalar(tip.length());
  bone.quaternion.setFromUnitVectors(UP, tip.clone().normalize());
  const joint = new Mesh(JOINT, AMBER);
  bone.renderOrder = LAST;
  joint.renderOrder = LAST + 1;
  return new Group().add(bone, joint);
}

/** Draws each bone of a Kromie on the bone itself, so that it moves with it. The answer takes them
 *  away. */
export function showBones(kromie: Object3D): () => void {
  const bones: Object3D[] = [];
  kromie.traverse((part) => part.userData.tip && bones.push(part));
  const shown = bones.map((bone) => {
    const shape = drawn(new Vector3().fromArray(bone.userData.tip));
    bone.add(shape);
    return shape;
  });
  return () => {
    for (const shape of shown) {
      shape.removeFromParent();
    }
  };
}
