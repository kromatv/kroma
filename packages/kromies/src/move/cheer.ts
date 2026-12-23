import { arms, type Move } from './pose';
import { sway } from './time';

const BOUNCE = 0.6;

/** 0 with the knees bent, 1 up on its toes: quick at the bottom and slow at the top, like
 *  anything that weighs something. */
function heightAt(time: number): number {
  const phase = (time % BOUNCE) / BOUNCE;
  return 1 - (2 * phase - 1) ** 2;
}

/** Both arms up, bouncing on its toes. They never leave the ground. */
export const cheer: Move = {
  seconds: 2 * BOUNCE,
  pose: (time) => {
    const height = heightAt(time);
    const flap = 0.2 * sway(time - 0.05, BOUNCE / 2);
    const foot = { lift: 0, toes: -26 * height * height };
    return {
      aims: arms([0.78, 0.5 + 0.2 * height, 0.1], [0.55, 0.8 + flap, 0.14]),
      tilt: 3.5 * sway(time, 2 * BOUNCE),
      rise: -0.026 + 0.066 * height,
      stretch: 0.93 + 0.1 * height,
      feet: { footL: foot, footR: foot },
    };
  },
};
