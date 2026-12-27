import { MathUtils, Quaternion, Vector3 } from 'three';
import { FORE, SHOULDER, UPPER } from '../anatomy/anatomy';
import { type Direction, mirrored, type Pose, type Stance } from './pose';
import { smooth } from './time';

/** Where the shoulder goes when an arm comes round to the front of the ring, so that it passes
 *  before the face and not through it. */
export const ROUND = new Vector3(-0.045, -0.004, 0.082);

/** Which way the elbow goes: down, and away from the body. */
const ELBOW = new Vector3(0.9, -0.8, 0.35);

const NOD = new Vector3(1, 0, 0);
const TURN = new Vector3(0, 1, 0);
const TILT = new Vector3(0, 0, 1);

/** How much of the two parts of an arm is straight at most. */
const STRAIGHT = 0.985;

const root = new Vector3();
const toward = new Vector3();
const across = new Vector3();
const elbow = new Vector3();
const step = new Quaternion();

interface Reached {
  arm: Direction;
  fore: Direction;
  long: number;
  round: number;
}

function roundFor([x, , z]: Direction): number {
  return smooth((0.26 - x) / 0.13) * smooth((z - 0.04) / 0.07);
}

/** The left arm with its hand at this place of the body. It grows as long as it has to. */
function reached(hand: Direction): Reached {
  const round = roundFor(hand);
  root.set(...SHOULDER).addScaledVector(ROUND, round);
  toward.set(...hand).sub(root);
  const far = Math.max(1e-6, toward.length());
  const upper = Math.max(UPPER, far / STRAIGHT - FORE);
  toward.divideScalar(far);
  across.copy(ELBOW).addScaledVector(toward, -ELBOW.dot(toward)).normalize();
  const along = (far * far + upper * upper - FORE * FORE) / (2 * far);
  const reach = Math.min(upper, Math.max(-upper, along));
  const out = Math.sqrt(Math.max(0, upper * upper - reach * reach));
  elbow.copy(toward).multiplyScalar(reach).addScaledVector(across, out);
  const arm = elbow.toArray();
  const fore = toward.multiplyScalar(far).sub(elbow).toArray();
  return { arm, fore, long: upper / UPPER, round };
}

type Lean = Pick<Pose, 'nod' | 'turn' | 'tilt'>;

/** A direction of the body, in the room it leans in. */
function leaning([x, y, z]: Direction, { nod = 0, turn = 0, tilt = 0 }: Lean): Direction {
  return new Vector3(x, y, z)
    .applyQuaternion(step.setFromAxisAngle(NOD, MathUtils.degToRad(nod)))
    .applyQuaternion(step.setFromAxisAngle(TURN, MathUtils.degToRad(turn)))
    .applyQuaternion(step.setFromAxisAngle(TILT, MathUtils.degToRad(tilt)))
    .toArray();
}

/** A pose with each hand at a place of the body: metres to its left, up from the ground, and
 *  before it, on a body that stands still. The hands go with the body when it leans. */
export function hands(
  left: Direction,
  right: Direction,
  pose: Omit<Pose, 'aims'>,
): Pose & Pick<Stance, 'long' | 'round'> {
  const one = reached(left);
  const other = reached(mirrored(right));
  return {
    ...pose,
    aims: {
      armL: leaning(one.arm, pose),
      foreL: leaning(one.fore, pose),
      armR: leaning(mirrored(other.arm), pose),
      foreR: leaning(mirrored(other.fore), pose),
    },
    long: [one.long, other.long],
    round: [one.round, other.round],
  };
}
