import { MathUtils, type Object3D, Quaternion, Vector3 } from 'three';
import { ARMS, PIVOT_TO_BOTTOM, PIVOT_TO_GROUND } from '../anatomy/anatomy';
import { ROUND } from '../move/hands';
import type { Stance } from '../move/pose';
import type { Limb, Skeleton } from './skeleton';
import { stand } from './stand';

const NOD = new Vector3(1, 0, 0);
const TURN = new Vector3(0, 1, 0);
const TILT = new Vector3(0, 0, 1);

const step = new Quaternion();
const parent = new Quaternion();
const direction = new Vector3();

function lean(head: Object3D, pose: Stance): void {
  head.quaternion.setFromAxisAngle(NOD, MathUtils.degToRad(pose.nod));
  head.quaternion.premultiply(step.setFromAxisAngle(TURN, MathUtils.degToRad(pose.turn)));
  head.quaternion.premultiply(step.setFromAxisAngle(TILT, MathUtils.degToRad(pose.tilt)));
}

/** A body leans from the ground up, and is squashed onto its feet, not into the air. */
function carry(head: Object3D, { tilt, shift, rise, stretch }: Stance): void {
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

const SIDES = [
  { arm: 'armL', fore: 'foreL', mirror: new Vector3(1, 1, 1), side: 0 },
  { arm: 'armR', fore: 'foreR', mirror: new Vector3(-1, 1, 1), side: 1 },
] as const;

const shoulder = new Vector3();

/** A shoulder comes round to the front of the ring, and an upper arm grows, to reach with. */
function reachOut(arms: Skeleton['arms'], { long, round }: Stance): void {
  for (const { arm, fore, mirror, side } of SIDES) {
    shoulder.copy(ROUND).multiply(mirror);
    arms[arm].bone.position.copy(arms[arm].joint).addScaledVector(shoulder, round[side]);
    arms[fore].bone.position.copy(arms[fore].joint).multiplyScalar(long[side]);
  }
}

/** Puts every bone where the pose wants it. */
export function poseBones(skeleton: Skeleton, pose: Stance): void {
  const { head, arms } = skeleton;
  lean(head, pose);
  carry(head, pose);
  reachOut(arms, pose);
  for (const name of ARMS) {
    point(arms[name], head, direction.set(...pose.aims[name]));
  }
  stand(skeleton, pose.feet);
}
