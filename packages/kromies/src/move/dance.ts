import { type Move, mirrored } from './pose';
import { sway } from './time';

/** Side to side, one arm up and then the other. */
export const dance: Move = {
  seconds: 1.6,
  pose: (time) => {
    const side = sway(time, 1.6);
    const left = { arm: [0.88, 0.35 * side, 0.2], fore: [0.55, 0.85 * side, 0.3] } as const;
    const right = { arm: [0.88, -0.35 * side, 0.2], fore: [0.55, -0.85 * side, 0.3] } as const;
    return {
      aims: {
        armL: left.arm,
        foreL: left.fore,
        armR: mirrored(right.arm),
        foreR: mirrored(right.fore),
      },
      tilt: -11 * side,
      turn: 8 * sway(time + 0.4, 1.6),
      stretch: 1 + 0.035 * sway(time, 0.8),
    };
  },
};
