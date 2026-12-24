import { type Object3D, Vector3 } from 'three';
import { type ArmName, FEET, type FootName } from '../anatomy/anatomy';

/** A bone, where it hangs from the one that carries it, and which way it points at rest. */
export interface Limb {
  bone: Object3D;
  joint: Vector3;
  rest: Vector3;
  /** Where it ends, from its joint. */
  tip: Vector3;
}

export interface Leg {
  leg: Limb;
  foot: Object3D;
  /** Where the ankle is when the foot is flat on the ground. */
  ankle: Vector3;
}

export interface Skeleton {
  head: Object3D;
  arms: Record<ArmName, Limb>;
  legs: Record<FootName, Leg>;
}

/** The part of the model with this name. A model without it is not a Kromie. */
export function partOf(model: Object3D, name: string): Object3D {
  const part = model.getObjectByName(name);
  if (!part) {
    throw new Error(`The body has no ${name}.`);
  }
  return part;
}

function limbOf(model: Object3D, name: string): Limb {
  const bone = partOf(model, name);
  const tip = new Vector3().fromArray(bone.userData.tip);
  return { bone, joint: bone.position.clone(), rest: tip.clone().normalize(), tip };
}

function legOf(model: Object3D, head: Object3D, name: FootName): Leg {
  const leg = limbOf(model, FEET[name]);
  const foot = partOf(model, name);
  const ankle = head.position.clone().add(leg.joint).add(foot.position);
  return { leg, foot, ankle };
}

/** The bones of a model at rest. */
export function skeletonOf(model: Object3D): Skeleton {
  const head = partOf(model, 'head');
  return {
    head,
    arms: {
      armL: limbOf(model, 'armL'),
      foreL: limbOf(model, 'foreL'),
      armR: limbOf(model, 'armR'),
      foreR: limbOf(model, 'foreR'),
    },
    legs: { footL: legOf(model, head, 'footL'), footR: legOf(model, head, 'footR') },
  };
}
