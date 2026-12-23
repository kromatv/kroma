import { Vector3 } from 'three';
import type { Direction } from './pose';

/** The left shoulder of a body that stands still, and how long the two parts of an arm are. */
const SHOULDER = new Vector3(0.251, 0.27, 0.012);
const ARM = 0.066;
const FORE = 0.064;

const LONGEST = 0.999 * (ARM + FORE);

/** Which way the elbow goes: down, and away from the body. */
const ELBOW = new Vector3(0.5, -1, 0.1);

const toward = new Vector3();
const across = new Vector3();
const elbow = new Vector3();

/** How the two parts of the left arm point when its hand is at `hand`, or as near as it goes. */
export function reach(hand: Direction): { arm: Direction; fore: Direction } {
  toward.set(...hand).sub(SHOULDER);
  const far = Math.min(LONGEST, toward.length());
  toward.normalize();
  across.copy(ELBOW).addScaledVector(toward, -ELBOW.dot(toward)).normalize();
  const along = (far * far + ARM * ARM - FORE * FORE) / (2 * far);
  const out = Math.sqrt(Math.max(0, ARM * ARM - along * along));
  elbow.copy(toward).multiplyScalar(along).addScaledVector(across, out);
  const arm = elbow.toArray();
  const fore = toward.multiplyScalar(far).sub(elbow).toArray();
  return { arm, fore };
}
