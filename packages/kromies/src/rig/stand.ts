import { MathUtils, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { FOOT_NAMES, HEEL, TOE } from '../anatomy/anatomy';
import { FLAT, type Pose, type Step } from '../move/pose';
import type { Leg, Skeleton } from './skeleton';

const ACROSS = new Vector3(1, 0, 0);

const ankle = new Vector3();
const aim = new Vector3();
const back = new Quaternion();
const flat = new Quaternion();
const inside = new Matrix4();

/** How high the ankle goes when the foot turns on its heel, or on its toes. */
function heightOf({ lift, toes }: Step): number {
  const slope = Math.sin(MathUtils.degToRad(Math.abs(toes)));
  return lift + slope * (toes > 0 ? HEEL : TOE);
}

function plant({ leg, foot, ankle: rest }: Leg, head: Object3D, step: Step): void {
  ankle.copy(rest);
  ankle.y += heightOf(step);
  ankle.applyMatrix4(inside);
  aim.copy(ankle).sub(leg.joint);
  foot.position.copy(aim);
  leg.bone.quaternion.setFromUnitVectors(leg.rest, aim.normalize());
  foot.position.applyQuaternion(back.copy(leg.bone.quaternion).invert());
  back.copy(head.quaternion).multiply(leg.bone.quaternion).invert();
  flat.setFromAxisAngle(ACROSS, -MathUtils.degToRad(step.toes));
  foot.quaternion.copy(back).multiply(flat);
  foot.scale.set(1, 1, 1).divide(head.scale);
}

/** Keeps the feet where they stand, whatever the body above them does: the legs reach for them. */
export function stand({ head, legs }: Skeleton, feet: Pose['feet']): void {
  head.updateMatrix();
  inside.copy(head.matrix).invert();
  for (const name of FOOT_NAMES) {
    const leg = legs.get(name);
    if (leg) {
      plant(leg, head, feet?.[name] ?? FLAT);
    }
  }
}
