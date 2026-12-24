import { MathUtils, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';
import { FOOT_NAMES, HEEL, TOE } from '../anatomy/anatomy';
import type { Stance, Step } from '../move/pose';
import type { Leg, Skeleton } from './skeleton';

const ACROSS = new Vector3(1, 0, 0);

const ankle = new Vector3();
const aim = new Vector3();
const back = new Quaternion();
const flat = new Quaternion();
const inside = new Matrix4();

/** Past this many degrees a heel rolls no further: it is round. */
const ROUND_HEEL = 60;

/** How high the ankle goes when the foot turns on its heel, or on its toes, and still touches
 *  the ground. */
export function heightOf({ lift, toes }: Step): number {
  if (toes > 0) {
    const rolled = Math.min(1, toes / ROUND_HEEL);
    return lift + HEEL * Math.sin(0.5 * Math.PI * rolled);
  }
  return lift + TOE * Math.sin(MathUtils.degToRad(-toes));
}

function plant({ leg, foot, ankle: rest }: Leg, head: Object3D, step: Step): void {
  ankle.copy(rest);
  ankle.y += heightOf(step);
  ankle.z += step.ahead ?? 0;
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
export function stand({ head, legs }: Skeleton, feet: Stance['feet']): void {
  head.updateMatrix();
  inside.copy(head.matrix).invert();
  for (const name of FOOT_NAMES) {
    plant(legs[name], head, feet[name]);
  }
}
