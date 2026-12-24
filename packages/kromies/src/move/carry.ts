import { hands } from './hands';
import { CARRYING, type Hand, mirrored, type Stance } from './pose';

const IN_BOTH = [0.122, 0.172, 0.196] as const;

function aimsOf(pose: Stance, by: Hand): Pick<Stance, 'aims' | 'long' | 'round'> {
  const [leftLong, rightLong] = pose.long;
  const [leftRound, rightRound] = pose.round;
  if (by === 'left') {
    return { aims: { ...pose.aims, ...CARRYING }, long: [1, rightLong], round: [0, rightRound] };
  }
  const right = { armR: mirrored(CARRYING.armL), foreR: mirrored(CARRYING.foreL) };
  return { aims: { ...pose.aims, ...right }, long: [leftLong, 1], round: [leftRound, 0] };
}

/** The same instant with its arms round something it holds. */
export function carrying(pose: Stance, by: Hand): Stance {
  if (by === 'both') {
    const { nod, turn, tilt } = pose;
    const {
      aims,
      long = pose.long,
      round = pose.round,
    } = hands(IN_BOTH, mirrored(IN_BOTH), {
      nod,
      turn,
      tilt,
    });
    return { ...pose, aims, long, round };
  }
  return { ...pose, ...aimsOf(pose, by) };
}
