import { type Object3D, Vector3 } from 'three';
import { ARMS, type ArmName, FEET, FOOT_NAMES, type FootName } from '../anatomy/anatomy';

/** A bone, where it hangs from the one that carries it, and which way it points at rest. */
export interface Limb {
  bone: Object3D;
  joint: Vector3;
  rest: Vector3;
}

export interface Leg {
  leg: Limb;
  foot: Object3D;
  /** Where the ankle is when the foot is flat on the ground. */
  ankle: Vector3;
}

export interface Skeleton {
  head: Object3D;
  arms: ReadonlyMap<ArmName, Limb>;
  legs: ReadonlyMap<FootName, Leg>;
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
  const [x = 0, y = -1, z = 0]: number[] = bone.userData.tip ?? [];
  return { bone, joint: bone.position.clone(), rest: new Vector3(x, y, z).normalize() };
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
    arms: new Map(ARMS.map((name) => [name, limbOf(model, name)])),
    legs: new Map(FOOT_NAMES.map((name) => [name, legOf(model, head, name)])),
  };
}
