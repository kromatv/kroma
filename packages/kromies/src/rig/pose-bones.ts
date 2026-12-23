import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import { LIMBS, type LimbName } from '../anatomy/anatomy';
import type { Pose } from '../move/pose';

export interface Limb {
  bone: Object3D;
  /** Which way it points when nothing moves it, from its own joint. */
  rest: Vector3;
}

export interface Skeleton {
  head: Object3D;
  limbs: ReadonlyMap<LimbName, Limb>;
}

const NOD = new Vector3(1, 0, 0);
const TURN = new Vector3(0, 1, 0);
const TILT = new Vector3(0, 0, 1);

const step = new Quaternion();
const parent = new Quaternion();
const direction = new Vector3();

function lean(head: Object3D, pose: Pose): void {
  head.quaternion.setFromAxisAngle(NOD, MathUtils.degToRad(pose.nod ?? 0));
  head.quaternion.premultiply(step.setFromAxisAngle(TURN, MathUtils.degToRad(pose.turn ?? 0)));
  head.quaternion.premultiply(step.setFromAxisAngle(TILT, MathUtils.degToRad(pose.tilt ?? 0)));
}

function inTheRoom(bone: Object3D, head: Object3D, into: Quaternion): Quaternion {
  into.identity();
  for (let up = bone.parent; up; up = up === head ? null : up.parent) {
    into.premultiply(up.quaternion);
  }
  return into;
}

function point({ bone, rest }: Limb, head: Object3D, aim: Vector3): void {
  inTheRoom(bone, head, parent);
  aim.normalize().applyQuaternion(parent.invert());
  bone.quaternion.setFromUnitVectors(rest, aim);
}

/** Puts every bone where the pose wants it. */
export function poseBones({ head, limbs }: Skeleton, pose: Pose): void {
  lean(head, pose);
  for (const name of LIMBS) {
    const limb = limbs.get(name);
    const aim = pose.aims[name];
    if (limb && aim) {
      point(limb, head, direction.set(...aim));
    } else {
      limb?.bone.quaternion.identity();
    }
  }
}
