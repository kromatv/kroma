import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import { ARMS, PIVOT_TO_BOTTOM, PIVOT_TO_GROUND } from '../anatomy/anatomy';
import type { Pose } from '../move/pose';
import type { Limb, Skeleton } from './skeleton';
import { stand } from './stand';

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

/** A body leans from the ground up, and is squashed onto its feet, not into the air. */
function carry(head: Object3D, pose: Pose): void {
  const { tilt = 0, shift = 0, rise = 0, stretch = 1 } = pose;
  const angle = MathUtils.degToRad(tilt);
  const wide = 1 / Math.sqrt(stretch);
  head.scale.set(wide, stretch, wide);
  head.position.x = shift - PIVOT_TO_GROUND * Math.sin(angle);
  head.position.y = PIVOT_TO_GROUND * Math.cos(angle) + rise + PIVOT_TO_BOTTOM * (stretch - 1);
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
export function poseBones(skeleton: Skeleton, pose: Pose): void {
  const { head, arms } = skeleton;
  lean(head, pose);
  carry(head, pose);
  for (const name of ARMS) {
    const limb = arms.get(name);
    const aim = pose.aims[name];
    if (limb && aim) {
      point(limb, head, direction.set(...aim));
    }
  }
  stand(skeleton, pose.feet);
}
